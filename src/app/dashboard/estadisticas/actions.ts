"use server";

import { getSession } from "@/lib/auth/session";
import { DataBaseRepository } from "@/db/data-bases";
import { DataBaseMessageRepository } from "@/db/data-base-messages";
import { db } from "@/db/db";
import { chats } from "@/db/schema";
import { decryptDatabaseUrl, encryptDatabaseUrl } from "@/lib/db-encryption";
import { PostgresConnection } from "@/lib/postgres-connection";
import { extractSqlFromText, isReadOnlySql } from "@/lib/sql-safety";
import OpenAI from "openai";
import { logger } from "@/lib/logger";
import { and, desc, eq } from "drizzle-orm";
import { processAndStoreDatabaseDescription } from "@/lib/database-description";

const MAX_ITERATIONS = 5;

// Maximum number of previous conversation turns to include as context.
const MAX_CONTEXT_MESSAGES = 10;

// Timeout in ms for database description generation (schema fetch + LLM + embeddings).
// Prevents the Connect database action from hanging indefinitely if the LLM or
// embedding service is slow or unreachable.
const DESCRIPTION_TIMEOUT_MS = 300_000;

/**
 * Wraps a promise with a timeout. Rejects with a TimeoutError if the promise
 * does not settle within `ms` milliseconds.
 */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: NodeJS.Timeout | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timeoutId = null;
      reject(new Error(`Operation timed out after ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  }
}

// Each server action invocation is stateless, so we create and dispose
// the connection per call.

export async function connectDatabase(url: string, name: string | null) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired." };
  }

  if (!url || !url.trim()) {
    return { error: "Database URL is required." };
  }

  const trimmedUrl = url.trim();

  // Validate it's a PostgreSQL URL
  if (
    !trimmedUrl.startsWith("postgres://") &&
    !trimmedUrl.startsWith("postgresql://")
  ) {
    return {
      error:
        "Only PostgreSQL URLs (postgres:// or postgresql://) are supported.",
    };
  }

  if (await DataBaseRepository.existsByUrlAndUser(trimmedUrl, session.userId)) {
    return { error: "This database is already connected." };
  }

  // Test the connection before saving
  const connection = new PostgresConnection();
  try {
    await connection.connect(trimmedUrl);
    await connection.getSchema();
  } catch (error) {
    logger.error({ err: error }, "Failed to connect to database");
    return {
      error: `Could not connect to the database: ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    await connection.disconnect();
  }

  // Encrypt and save
  const urlEncrypted = encryptDatabaseUrl(trimmedUrl);
  let database;
  try {
    database = await DataBaseRepository.create({
      userId: session.userId,
      name: name?.trim() || null,
      urlEncrypted,
    });
  } catch (error) {
    logger.error({ err: error }, "Failed to save database connection");
    return { error: "Could not save the database connection." };
  }

  // Generate and store database description chunks for vector search.
  // Wrapped in a timeout so the connection is never left hanging if the LLM
  // or embedding service is slow/unreachable.
  let descriptionProcessed = false;
  try {
    const descriptionResult = (async () => {
      logger.info(
        { databaseId: database.id },
        "Starting database description processing",
      );

      // Step 1: Connect to the user database
      logger.info(
        { databaseId: database.id },
        "Connecting to user database for schema inspection",
      );
      const connection = new PostgresConnection();
      await connection.connect(trimmedUrl);
      logger.info(
        { databaseId: database.id },
        "Connected to user database for schema inspection",
      );

      // Step 2: Fetch schema (tables and columns)
      logger.info(
        { databaseId: database.id },
        "Fetching database schema (tables and columns)",
      );
      const tables = await connection.getSchema();

      // Step 2b: Filter out sensitive tables (API keys, bank accounts, payroll, etc.)
      // These tables contain confidential data that should not be sent to the LLM.
      const EXCLUDED_TABLE_PATTERNS = [
        "api_key",
        "bank_account",
        "bank_statement",
        "partner_bank_account",
        "payroll",
        "payslip",
        "expense_report",
        "journal_entry",
        "secret",
        "token",
        "password",
        "credential",
      ];
      const excludedTableNames = tables
        .filter((t) =>
          EXCLUDED_TABLE_PATTERNS.some((pattern) =>
            t.tableName.toLowerCase().includes(pattern),
          ),
        )
        .map((t) => t.tableName);
      const filteredTables = tables.filter(
        (t) =>
          !EXCLUDED_TABLE_PATTERNS.some((pattern) =>
            t.tableName.toLowerCase().includes(pattern),
          ),
      );

      logger.info(
        {
          databaseId: database.id,
          tableCount: tables.length,
          excludedTableCount: excludedTableNames.length,
          excludedTables: excludedTableNames,
          includedTableCount: filteredTables.length,
          tables: filteredTables.map((t) => t.tableName),
          totalColumns: filteredTables.reduce(
            (sum, t) => sum + t.columns.length,
            0,
          ),
        },
        "Database schema fetched (sensitive tables filtered)",
      );

      // Step 3: Fetch foreign key relationships
      logger.info(
        { databaseId: database.id },
        "Fetching foreign key relationships",
      );
      const relationships = await connection.getRelationships();
      logger.info(
        {
          databaseId: database.id,
          relationshipCount: relationships.length,
        },
        "Foreign key relationships fetched",
      );

      // Step 4: Build relationships description string (none, only table names are sent)
      const relationshipsDescription = "";
      logger.info(
        {
          databaseId: database.id,
          relationshipsDescriptionLength: relationshipsDescription.length,
        },
        "Relationships description omitted (table names only)",
      );

      // Step 5: Build schema description string (table names only)
      logger.info(
        { databaseId: database.id },
        "Building schema description string",
      );
      const schemaDescription = filteredTables
        .map((table) => `Table: ${table.tableName}`)
        .join("\n");
      logger.info(
        {
          databaseId: database.id,
          schemaDescriptionLength: schemaDescription.length,
        },
        "Schema description string built",
      );

      // Step 6: Generate LLM description, chunk, and store with embeddings
      logger.info(
        { databaseId: database.id },
        "Generating LLM database description and storing chunks with embeddings",
      );
      await processAndStoreDatabaseDescription({
        dataBaseId: database.id,
        schemaDescription,
        relationshipsDescription,
      });
      logger.info(
        { databaseId: database.id },
        "Database description chunks stored with embeddings",
      );

      // Step 7: Disconnect
      await connection.disconnect();
      logger.info(
        { databaseId: database.id },
        "Disconnected from user database after description processing",
      );

      return true;
    })();

    descriptionProcessed = await withTimeout(
      descriptionResult,
      DESCRIPTION_TIMEOUT_MS,
    );
    logger.info(
      { databaseId: database.id, descriptionProcessed },
      "Database description processing completed",
    );
  } catch (error) {
    logger.error(
      { err: error, databaseId: database.id },
      "Failed to generate database description",
    );
    // Don't fail the connection if description generation fails
  }

  return { success: true, database, descriptionProcessed };
}

export async function listDatabases() {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", databases: [] };
  }

  const databases = await DataBaseRepository.listByUser(session.userId);
  return { databases };
}

export async function deleteDatabase(id: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired." };
  }

  await DataBaseRepository.deleteByIdAndUser(id, session.userId);
  return { success: true };
}

export async function getDatabaseMessages(chatId: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", messages: [] };
  }

  // Verify the chat belongs to the user
  const chat = await db
    .select({ id: chats.id, userId: chats.userId })
    .from(chats)
    .where(eq(chats.id, chatId))
    .limit(1);

  if (!chat[0] || chat[0].userId !== session.userId) {
    return { error: "Chat not found.", messages: [] };
  }

  const messageRows =
    await DataBaseMessageRepository.listMessagesByChat(chatId);

  const messagesWithSteps = await Promise.all(
    messageRows.map(async (msg) => {
      const steps = await DataBaseMessageRepository.listStepsByMessage(msg.id);
      const cycles = steps.map((step) => ({
        step: step.stepNumber,
        type: step.stepType as
          | "schema"
          | "sql"
          | "execute"
          | "validate"
          | "answer",
        message: step.message,
        sql: step.sql ?? undefined,
        rows: step.rows ?? [],
        rowCount: step.rowCount ?? undefined,
      }));

      // Extract sql, rows, rowCount from the last step that has them
      const lastWithData = [...cycles].reverse().find((c) => c.sql);
      const sql = lastWithData?.sql;
      const rows = lastWithData?.rows;
      const rowCount = lastWithData?.rowCount;

      return {
        ...msg,
        cycles,
        sql,
        rows,
        rowCount,
      };
    }),
  );

  return { messages: messagesWithSteps };
}

export async function getChatForDatabase(databaseId: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", chatId: null };
  }

  const [chat] = await db
    .select({ id: chats.id })
    .from(chats)
    .where(
      and(eq(chats.userId, session.userId), eq(chats.databaseId, databaseId)),
    )
    .orderBy(desc(chats.updatedAt))
    .limit(1);

  return { chatId: chat?.id ?? null };
}

interface AgentCycleStep {
  step: number;
  type: "schema" | "sql" | "execute" | "validate" | "answer";
  message: string;
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
}

interface AskDatabaseResult {
  answer?: string;
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  cycles: AgentCycleStep[];
  messageId?: string;
  chatId?: string;
  error?: string;
}

export async function askDatabaseQuestion(
  databaseId: string,
  question: string,
  chatId: string | null,
): Promise<AskDatabaseResult> {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", cycles: [] };
  }

  if (!question || !question.trim()) {
    return { error: "Write a question before sending it.", cycles: [] };
  }

  const trimmedQuestion = question.trim();

  // Load the database connection
  const database = await DataBaseRepository.findByIdAndUser(
    databaseId,
    session.userId,
  );
  if (!database) {
    return { error: "Database not found.", cycles: [] };
  }

  let connectionString: string;
  try {
    connectionString = decryptDatabaseUrl(database.urlEncrypted);
  } catch {
    return { error: "Could not decrypt the database URL.", cycles: [] };
  }

  // Ensure we have a chat to associate the message with
  let resolvedChatId = chatId;
  if (!resolvedChatId) {
    const chat =
      await DataBaseMessageRepository.findOrCreateChatByDatabaseAndUser(
        session.userId,
        databaseId,
        database.name ?? null,
      );
    resolvedChatId = chat.id;
  }

  // Use previous conversation turns as context so the agent can follow the
  // ongoing conversation (excluding the question being answered now).
  const previousMessages = (
    await DataBaseMessageRepository.listMessagesByChat(resolvedChatId)
  ).slice(-MAX_CONTEXT_MESSAGES);
  const historyMessages: { role: "user" | "assistant"; content: string }[] =
    previousMessages.flatMap((message) => [
      { role: "user", content: message.question },
      { role: "assistant", content: message.answer },
    ]);

  const connection = new PostgresConnection();
  const cycles: AgentCycleStep[] = [];

  try {
    await connection.connect(connectionString);

    // Step 1: Inspect schema
    cycles.push({
      step: 1,
      type: "schema",
      message: "Inspecting database schema...",
    });

    logger.info(
      {
        databaseId,
        userId: session.userId,
        step: 1,
        type: "schema",
        message: "Inspecting database schema...",
      },
      "Agent cycle: inspecting schema",
    );

    const tables = await connection.getSchema();

    // Fetch foreign key relationships dynamically so the agent knows how to join tables
    const relationships = await connection.getRelationships();

    const relationshipsDescription = relationships
      .map(
        (fk) =>
          `${fk.sourceTable}.${fk.sourceColumn} → ${fk.targetTable}.${fk.targetColumn}`,
      )
      .join("\n");

    const schemaDescription = tables
      .map(
        (table) =>
          `Table: ${table.tableName}\n` +
          table.columns
            .map((col) => {
              const exactType =
                col.udtName && col.udtName !== col.dataType
                  ? `${col.dataType} (PostgreSQL: ${col.udtName})`
                  : col.dataType;
              const size = col.characterMaximumLength
                ? `, length ${col.characterMaximumLength}`
                : col.numericPrecision != null
                  ? `, precision ${col.numericPrecision}${col.numericScale != null ? `, scale ${col.numericScale}` : ""}`
                  : "";
              const constraints = [
                col.isNullable ? "NULL" : "NOT NULL",
                col.isPrimaryKey ? "PRIMARY KEY" : null,
              ]
                .filter(Boolean)
                .join(", ");
              return `  - ${col.columnName} (${exactType}${size ? size : ""}, ${constraints})`;
            })
            .join("\n"),
      )
      .join("\n\n");

    cycles.push({
      step: 2,
      type: "schema",
      message: `Found ${tables.length} table(s) in the database.`,
      rows: tables.map((t) => ({
        table: t.tableName,
        columns: t.columns.length,
      })),
    });

    logger.info(
      {
        databaseId,
        userId: session.userId,
        step: 2,
        type: "schema",
        message: `Found ${tables.length} table(s)`,
        tables: tables.map((t) => t.tableName),
      },
      "Agent cycle: schema inspected",
    );

    const openai = new OpenAI({
      baseURL: process.env.NVIDIA_BASE_URL,
      apiKey: process.env.NVIDIA_API_KEY,
    });

    let lastError: string | null = null;
    let lastSql: string | null = null;
    let lastErrorCode: string | null = null;
    let finalSql: string | null = null;
    let finalRows: Record<string, unknown>[] | null = null;
    let finalRowCount = 0;
    let savedMessageId: string | null = null;

    // Iterative agent loop
    for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
      cycles.push({
        step: iteration * 10 + 1,
        type: "sql",
        message: `Generating read-only SQL query (attempt ${iteration})...`,
      });

      logger.info(
        {
          databaseId,
          userId: session.userId,
          iteration,
          step: iteration * 10 + 1,
          type: "sql",
          message: `Generating read-only SQL query (attempt ${iteration})...`,
        },
        "Agent cycle: generating SQL query",
      );

      const systemPrompt = `
You are a PostgreSQL expert. Your task is to generate a SINGLE read-only SELECT query that answers the user's question.

STRICT RULES:
1. Output ONLY a valid SQL SELECT statement. No markdown, no explanations, no extra text.
2. Only SELECT queries are allowed. No INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, TRUNCATE, etc.
3. Do not use transactions (BEGIN/COMMIT).
4. Use only tables and columns from the provided schema.
   Respect exact PostgreSQL types: use date/time columns for temporal functions, numeric types for arithmetic and UUID/enum values exactly as declared.
5. Prefer explicit column names over SELECT *.
6. Do NOT use CTEs (WITH clauses), subqueries, or nested SELECTs unless needed to reference a derived column alias in GROUP BY or ORDER BY. Use JOINs between tables instead.
7. Add LIMIT 100 to avoid huge results.
8. Whenever possible, return at most two result columns: a dimension/category/time column (X) and a numeric measure column (Y). Use readable aliases and an appropriate GROUP BY/ORDER BY.
9. Prefer time columns for the X axis when the question involves trends, periods, dates, months, years, or history. Return the time value and a numeric aggregate as exactly two columns.
10. Use count, sum, avg, or another numeric measure for the Y axis whenever the question asks for quantities or rankings.
11. PostgreSQL does NOT allow SELECT aliases in GROUP BY or ORDER BY. Repeat the full expression in GROUP BY and ORDER BY, or use positional references like GROUP BY 1.
12. In queries with GROUP BY, ORDER BY can only reference grouped columns or aggregate expressions, not arbitrary columns.
13. If the question cannot be answered with a SELECT query, output exactly: SELECT 'Unable to answer' AS result;

DATABASE SCHEMA:
${schemaDescription}

TABLE RELATIONSHIPS (foreign keys):
${relationshipsDescription || "No foreign key relationships found."}

USER QUESTION:
${trimmedQuestion}
`;

      const userPrompt: string = lastError
        ? `The previous query failed or did not answer the question. Error: ${lastError}\n\nPrevious SQL:\n${lastSql}\n\nPlease generate a corrected read-only SELECT query.`
        : `Generate a read-only SELECT query to answer: ${trimmedQuestion}`;

      const completion = await openai.chat.completions.create({
        model: process.env.PRIMARY_MODEL!,
        temperature: 0.1,
        messages: [
          { role: "system", content: systemPrompt },
          ...historyMessages,
          { role: "user", content: userPrompt },
        ],
      });

      const rawSql: string =
        completion.choices[0]?.message?.content?.trim() || "";
      const sql: string = extractSqlFromText(rawSql) || rawSql.trim();

      // Loop detection: same SQL as previous iteration means we are stuck.
      if (lastSql !== null && sql === lastSql) {
        lastError = `The model keeps generating the same failing query. Stopping to avoid useless retries. Last SQL:\n${sql}`;
        cycles.push({
          step: iteration * 10 + 2,
          type: "sql",
          message: `Attempt ${iteration}: Same SQL repeated as previous attempt. Stopping.`,
          sql,
        });
        break;
      }

      lastSql = sql;

      logger.info(
        {
          databaseId,
          userId: session.userId,
          iteration,
          step: iteration * 10 + 1,
          type: "sql",
          message: `Generated SQL (attempt ${iteration})`,
          sql,
        },
        "Agent cycle: SQL generated",
      );

      if (!isReadOnlySql(sql)) {
        lastError = "Generated SQL is not a read-only SELECT query.";
        cycles.push({
          step: iteration * 10 + 2,
          type: "sql",
          message: `Attempt ${iteration}: SQL rejected (not read-only). Retrying...`,
          sql,
        });

        logger.warn(
          {
            databaseId,
            userId: session.userId,
            iteration,
            step: iteration * 10 + 2,
            type: "sql",
            message: `SQL rejected (attempt ${iteration}): not read-only`,
            sql,
          },
          "Agent cycle: SQL rejected",
        );
        continue;
      }

      finalSql = sql;

      cycles.push({
        step: iteration * 10 + 3,
        type: "execute",
        message: `Executing query (attempt ${iteration})...`,
        sql,
      });

      logger.info(
        {
          databaseId,
          userId: session.userId,
          iteration,
          step: iteration * 10 + 3,
          type: "execute",
          message: `Executing query (attempt ${iteration})...`,
          sql,
        },
        "Agent cycle: executing query",
      );

      try {
        const { rows, rowCount } = await connection.executeReadOnlyQuery(sql);
        finalRows = rows;
        finalRowCount = rowCount;

        logger.info(
          {
            databaseId,
            userId: session.userId,
            iteration,
            step: iteration * 10 + 3,
            type: "execute",
            message: `Query executed (attempt ${iteration})`,
            sql,
            rows: rows.length,
            rowCount,
          },
          "Agent cycle: query executed",
        );

        if (rows.length === 0) {
          lastError = "The query returned no rows. Try a different approach.";
          cycles.push({
            step: iteration * 10 + 4,
            type: "validate",
            message: `Attempt ${iteration}: Query returned no rows. Retrying...`,
            sql,
            rows: [],
            rowCount: 0,
          });

          logger.warn(
            {
              databaseId,
              userId: session.userId,
              iteration,
              step: iteration * 10 + 4,
              type: "validate",
              message: `Query returned no rows (attempt ${iteration})`,
              sql,
            },
            "Agent cycle: no rows returned",
          );
          continue;
        }

        // Step: Validate with LLM if the answer addresses the question
        cycles.push({
          step: iteration * 10 + 5,
          type: "validate",
          message: `Validating if results answer the question (attempt ${iteration})...`,
          sql,
          rows,
          rowCount,
        });

        logger.info(
          {
            databaseId,
            userId: session.userId,
            iteration,
            step: iteration * 10 + 5,
            type: "validate",
            message: `Validating results (attempt ${iteration})`,
            sql,
            rows: rows.length,
            rowCount,
          },
          "Agent cycle: validating results",
        );

        const validationCompletion = await openai.chat.completions.create({
          model: process.env.PRIMARY_MODEL!,
          temperature: 0.1,
          messages: [
            {
              role: "system",
              content:
                "You are a validation expert. Given a user question, a SQL query, and the query results, determine if the results fully answer the question. Respond with exactly 'YES' if the results answer the question, or 'NO' followed by a brief explanation of what is missing.",
            },
            ...historyMessages,
            {
              role: "user",
              content: `User question: ${trimmedQuestion}\n\nSQL query: ${sql}\n\nQuery results (${rows.length} rows):\n${JSON.stringify(rows.slice(0, 20), null, 2)}\n\nDoes this answer the question?`,
            },
          ],
        });

        const validationResult: string =
          validationCompletion.choices[0]?.message?.content?.trim() || "";

        logger.info(
          {
            databaseId,
            userId: session.userId,
            iteration,
            step: iteration * 10 + 5,
            type: "validate",
            message: `Validation result (attempt ${iteration}): ${validationResult}`,
            sql,
            validationResult,
          },
          "Agent cycle: validation result",
        );

        if (/^YES/i.test(validationResult)) {
          // Success - generate final answer
          cycles.push({
            step: iteration * 10 + 6,
            type: "answer",
            message: `Results validated. Generating final answer...`,
            sql,
            rows,
            rowCount,
          });

          logger.info(
            {
              databaseId,
              userId: session.userId,
              iteration,
              step: iteration * 10 + 6,
              type: "answer",
              message: `Results validated, generating final answer (attempt ${iteration})`,
              sql,
              rows: rows.length,
              rowCount,
            },
            "Agent cycle: results validated",
          );

          const answerCompletion = await openai.chat.completions.create({
            model: process.env.PRIMARY_MODEL!,
            temperature: 0.3,
            messages: [
              {
                role: "system",
                content:
                  "You are a helpful assistant. Answer the user's question using only the provided query results. Be concise and clear. If the results are empty, say so.",
              },
              ...historyMessages,
              {
                role: "user",
                content: `User question: ${trimmedQuestion}\n\nQuery results:\n${JSON.stringify(rows, null, 2)}`,
              },
            ],
          });

          const answer: string =
            answerCompletion.choices[0]?.message?.content?.trim() ||
            "No answer could be generated.";

          logger.info(
            {
              databaseId,
              userId: session.userId,
              iteration,
              step: iteration * 10 + 6,
              type: "answer",
              message: `Final answer generated (attempt ${iteration})`,
              answer,
            },
            "Agent cycle: final answer generated",
          );

          // Persist message and steps
          const savedMessage = await DataBaseMessageRepository.createMessage(
            resolvedChatId,
            trimmedQuestion,
            answer,
          );
          savedMessageId = savedMessage.id;

          let stepIndex = 0;
          for (const cycle of cycles) {
            await DataBaseMessageRepository.createStep(savedMessageId, {
              stepNumber: ++stepIndex,
              stepType: cycle.type,
              message: cycle.message,
              sql: cycle.sql ?? null,
              rows: cycle.rows ?? null,
              rowCount: cycle.rowCount ?? null,
            });
          }

          return {
            answer,
            sql: finalSql ?? undefined,
            rows: finalRows ?? undefined,
            rowCount: finalRowCount,
            cycles,
            messageId: savedMessage.id,
            chatId: resolvedChatId,
          };
        }

        lastError = validationResult;
        cycles.push({
          step: iteration * 10 + 4,
          type: "validate",
          message: `Attempt ${iteration}: Results did not fully answer the question. ${validationResult}`,
          sql,
          rows,
          rowCount,
        });
      } catch (error) {
        const pgError = error as
          | { code?: string; message?: string }
          | undefined;
        const errorCode = pgError?.code ?? null;
        lastError = error instanceof Error ? error.message : String(error);

        // Loop detection: same database error code on different SQLs means we
        // are stuck (e.g. GROUP BY alias not supported, ungrouped column).
        if (lastErrorCode !== null && errorCode === lastErrorCode) {
          lastError = `The model keeps failing with the same database error (${errorCode}). Stopping to avoid useless retries. Last error: ${lastError}`;
          cycles.push({
            step: iteration * 10 + 4,
            type: "execute",
            message: `Attempt ${iteration}: Same database error (${errorCode}) repeated on a different query. Stopping.`,
            sql,
          });
          break;
        }
        lastErrorCode = errorCode;

        cycles.push({
          step: iteration * 10 + 4,
          type: "execute",
          message: `Attempt ${iteration}: Query execution error. ${lastError}`,
          sql,
        });
      }
    }

    // Persist failed message too
    const savedMessage = await DataBaseMessageRepository.createMessage(
      resolvedChatId,
      trimmedQuestion,
      `I was unable to generate a query that answers your question.`,
    );
    savedMessageId = savedMessage.id;

    let stepIndex = 0;
    for (const cycle of cycles) {
      await DataBaseMessageRepository.createStep(savedMessageId, {
        stepNumber: ++stepIndex,
        stepType: cycle.type,
        message: cycle.message,
        sql: cycle.sql ?? null,
        rowCount: cycle.rowCount ?? null,
      });
    }

    return {
      error: `Could not obtain a satisfactory answer.`,
      answer: lastError
        ? `I was unable to generate a query that answers your question. Last database error: ${lastError}`
        : `I was unable to generate a query that answers your question.`,
      sql: finalSql ?? undefined,
      rows: finalRows ?? undefined,
      rowCount: finalRowCount,
      cycles,
      messageId: savedMessage.id,
      chatId: resolvedChatId,
    };
  } catch (error) {
    logger.error({ err: error, databaseId }, "Database question failed");
    return {
      error:
        error instanceof Error
          ? error.message
          : "An unexpected error occurred.",
      answer: "An unexpected error occurred while processing your question.",
      cycles,
      chatId: resolvedChatId,
    };
  } finally {
    await connection.disconnect();
  }
}
