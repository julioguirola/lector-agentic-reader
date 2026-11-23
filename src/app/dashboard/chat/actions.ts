"use server";

import OpenAI from "openai";
import { revalidatePath } from "next/cache";

import { ChatRepository } from "@/db/chats";
import { DataBaseRepository } from "@/db/data-bases";
import { getSession } from "@/lib/auth/session";
import { detectPromptInjection } from "@/lib/injection-safety";
import { PostgresConnection } from "@/lib/postgres-connection";
import { decryptDatabaseUrl } from "@/lib/db-encryption";
import { extractSqlFromText, isReadOnlySql } from "@/lib/sql-safety";
import { logger } from "@/lib/logger";

// Maximum number of previous conversation turns to include as context.
const MAX_CONTEXT_MESSAGES = 10;
const MAX_ITERATIONS = 5;

const NO_INFO_ANSWER =
  "The information requested does not exist in the uploaded documents or connected databases.";

const NO_SOURCES_ANSWER = "Add a document or a database to start chatting.";

type ChartDataPayload = {
  title: string;
  xKey: string;
  yKey: string;
  xLabel: string;
  yLabel: string;
  rows: Record<string, unknown>[];
};

type ChatResponse = {
  answer: string;
  tableData?: Record<string, unknown>[];
  chartData?: ChartDataPayload;
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  source: "documents" | "database" | "both" | "none";
};

export async function getChatMessages(chatId: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", messages: [] };
  }

  const chat = await ChatRepository.findByIdAndUser(chatId, session.userId);
  if (!chat) {
    return { error: "Chat not found.", messages: [] };
  }

  return { messages: await ChatRepository.listMessages(chat.id) };
}

export type ChatStep =
  | "validating"
  | "searching"
  | "generating-sql"
  | "executing-sql"
  | "generating-answer"
  | "saving"
  | "completed"
  | "error";

export type ChatStepEvent = {
  step: ChatStep;
  status: "running" | "done" | "error";
  message: string;
  result?: unknown;
};

export async function sendChatMessage(
  chatId: string | null,
  question: string,
  onStep?: (event: ChatStepEvent) => void,
) {
  const session = await getSession();
  const userId = session?.userId;
  const trimmedQuestion = question.trim();

  logger.info(
    { chatId, userId, questionLength: trimmedQuestion.length },
    "[chat] sendChatMessage called",
  );

  if (!session) {
    logger.warn({}, "[chat] session expired");
    onStep?.({
      step: "validating",
      status: "error",
      message: "Session expired.",
    });
    return { error: "Your session has expired." };
  }
  if (!trimmedQuestion) {
    logger.warn({}, "[chat] empty question");
    onStep?.({
      step: "validating",
      status: "error",
      message: "Write a question before sending it.",
    });
    return { error: "Write a question before sending it." };
  }
  if (trimmedQuestion.length > 4000) {
    logger.warn({ length: trimmedQuestion.length }, "[chat] question too long");
    onStep?.({
      step: "validating",
      status: "error",
      message: "Questions must be 4,000 characters or fewer.",
    });
    return { error: "Questions must be 4,000 characters or fewer." };
  }

  const injection = detectPromptInjection(trimmedQuestion);
  if (injection.detected) {
    logger.warn(
      { chatId, userId, pattern: injection.pattern },
      "[chat] prompt injection attempt blocked",
    );
    onStep?.({
      step: "validating",
      status: "error",
      message: "Your question could not be processed. Please rephrase it.",
    });
    return { error: "Your question could not be processed. Please rephrase it." };
  }

  let existingChat: { id: string; title: string } | null = null;
  if (chatId) {
    existingChat = await ChatRepository.findByIdAndUser(chatId, session.userId);
    if (!existingChat) {
      logger.warn({ chatId, userId }, "[chat] chat not found");
      return { error: "Chat not found." };
    }
    logger.info(
      { chatId: existingChat.id, userId },
      "[chat] using existing chat",
    );
  }

  onStep?.({
    step: "validating",
    status: "done",
    message: "Session validated.",
  });

  // Step 1: Unified vector search - top 2 documents + top 1 database
  onStep?.({
    step: "searching",
    status: "running",
    message: "Searching documents and databases",
  });
  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      userId: session.userId,
      question: trimmedQuestion,
    },
    "[chat] step 1: unified vector search started",
  );

  const { documents, databases, chunks } =
    await ChatRepository.findUnifiedContext(trimmedQuestion, session.userId);

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      documentsFound: documents.length,
      databasesFound: databases.length,
      chunksFound: chunks.length,
      documentNames: documents.map((d) => d.nombre),
      databaseNames: databases.map((d) => d.name),
    },
    "[chat] step 1: unified vector search completed",
  );

  onStep?.({
    step: "searching",
    status: "done",
    message: `Found ${documents.length} document(s) and ${databases.length} database(s).`,
  });

  // Step 2: Determine if we have any sources
  const hasDocuments = documents.length > 0;
  const hasDatabases = databases.length > 0;

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      hasDocuments,
      hasDatabases,
    },
    "[chat] step 2: source availability",
  );

  if (!hasDocuments && !hasDatabases) {
    const resolvedChat =
      existingChat ??
      (await ChatRepository.create(session.userId, trimmedQuestion));
    const message = await ChatRepository.addQAMessage(
      resolvedChat.id,
      trimmedQuestion,
      NO_SOURCES_ANSWER,
      [],
      {
        chartData: undefined,
        tableData: undefined,
        source: "none",
      },
    );

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/chat");

    logger.info(
      { chatId: resolvedChat.id, messageId: message.id },
      "[chat] no sources, returned default message",
    );

    return {
      chat: { id: resolvedChat.id, title: resolvedChat.title },
      message: {
        ...message,
        answer: NO_SOURCES_ANSWER,
        tableData: undefined,
        chartData: undefined,
        source: "none" as const,
        sql: undefined,
        rows: undefined,
        rowCount: undefined,
      },
    };
  }

  // Use previous conversation turns as context
  let previousMessages: Array<{ question: string; answer: string }> = [];
  if (existingChat) {
    try {
      previousMessages = (
        await ChatRepository.listMessages(existingChat.id)
      ).slice(-MAX_CONTEXT_MESSAGES);
    } catch (error) {
      logger.error(
        { err: error, chatId: existingChat.id },
        "[chat] failed to load previous messages, continuing without history",
      );
    }
  }
  const historyMessages: { role: "user" | "assistant"; content: string }[] =
    previousMessages.flatMap((message) => [
      { role: "user", content: message.question },
      { role: "assistant", content: message.answer },
    ]);

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      previousMessagesCount: previousMessages.length,
      historyMessagesCount: historyMessages.length,
    },
    "[chat] history loaded",
  );

  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });

  // Step 3: Build context from documents and databases
  let documentContext = "";
  if (hasDocuments) {
    documentContext = documents
      .map((doc) => `[Document: ${doc.nombre}]\n${doc.content}`)
      .join("\n\n---\n\n");
  }

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      hasDocuments,
      documentContextLength: documentContext.length,
      documents: documents.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        contentLength: d.content.length,
      })),
    },
    "[chat] step 3: document context built",
  );

  let databaseContext = "";
  let selectedDatabaseId: string | null = null;
  let selectedDatabaseName: string | null = null;
  if (hasDatabases) {
    const db = databases[0];
    selectedDatabaseId = db.id;
    selectedDatabaseName = db.name;
    databaseContext = `Database: ${db.name ?? "Unnamed database"}\n\nDescription:\n${db.description}`;
  }

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      hasDatabases,
      selectedDatabaseId,
      selectedDatabaseName,
      databaseContextLength: databaseContext.length,
    },
    "[chat] step 3: database context built",
  );

  // Step 4: If we have a database, run the SQL agent cycle
  let dbResult: {
    answer?: string;
    sql?: string;
    rows?: Record<string, unknown>[];
    rowCount?: number;
    error?: string;
  } | null = null;

  if (selectedDatabaseId) {
    logger.info(
      {
        chatId: existingChat?.id ?? chatId ?? "(new)",
        databaseId: selectedDatabaseId,
        databaseName: selectedDatabaseName,
      },
      "[chat] step 4: SQL agent cycle started",
    );
    const database = await DataBaseRepository.findByIdAndUser(
      selectedDatabaseId,
      session.userId,
    );
    if (database) {
      let connectionString: string;
      try {
        connectionString = decryptDatabaseUrl(database.urlEncrypted);
      } catch {
        connectionString = "";
      }

      if (connectionString) {
        const connection = new PostgresConnection();
        try {
          await connection.connect(connectionString);
          const tables = await connection.getSchema();
          const relationships = await connection.getRelationships();

          logger.info(
            {
              chatId: existingChat?.id ?? chatId ?? "(new)",
              databaseId: selectedDatabaseId,
              tablesCount: tables.length,
              relationshipsCount: relationships.length,
            },
            "[chat] step 4: database schema loaded",
          );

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

          let lastError: string | null = null;
          let lastSql: string | null = null;
          let lastErrorCode: string | null = null;
          let finalSql: string | null = null;
          let finalRows: Record<string, unknown>[] | null = null;
          let finalRowCount = 0;

          onStep?.({
            step: "generating-sql",
            status: "running",
            message: "Generating SQL query",
          });

          for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
            logger.info(
              {
                chatId: existingChat?.id ?? chatId ?? "(new)",
                databaseId: selectedDatabaseId,
                iteration,
                maxIterations: MAX_ITERATIONS,
              },
              "[chat] step 4: SQL agent iteration",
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

            logger.info(
              {
                chatId: existingChat?.id ?? chatId ?? "(new)",
                databaseId: selectedDatabaseId,
                iteration,
                sql,
              },
              "[chat] step 4: SQL generated",
            );

            if (lastSql !== null && sql === lastSql) {
              lastError = `The model keeps generating the same failing query. Stopping. Last SQL:\n${sql}`;
              break;
            }

            lastSql = sql;

            if (!isReadOnlySql(sql)) {
              lastError = "Generated SQL is not a read-only SELECT query.";
              continue;
            }

            finalSql = sql;

            try {
              onStep?.({
                step: "executing-sql",
                status: "running",
                message: "Executing SQL query",
              });
              const { rows, rowCount } =
                await connection.executeReadOnlyQuery(sql);
              finalRows = rows;
              finalRowCount = rowCount;

              onStep?.({
                step: "executing-sql",
                status: "done",
                message: `Query returned ${rows.length} row(s).`,
              });

              logger.info(
                {
                  chatId: existingChat?.id ?? chatId ?? "(new)",
                  databaseId: selectedDatabaseId,
                  iteration,
                  sql,
                  rowsCount: rows.length,
                  rowCount,
                },
                "[chat] step 4: SQL executed",
              );

              if (rows.length === 0) {
                lastError =
                  "The query returned no rows. Try a different approach.";
                continue;
              }

              // Validate with LLM
              const validationCompletion = await openai.chat.completions.create(
                {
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
                },
              );

              const validationResult: string =
                validationCompletion.choices[0]?.message?.content?.trim() || "";

              if (/^YES/i.test(validationResult)) {
                logger.info(
                  {
                    chatId: existingChat?.id ?? chatId ?? "(new)",
                    databaseId: selectedDatabaseId,
                    iteration,
                    sql,
                  },
                  "[chat] step 4: SQL validation passed",
                );

                // Generate final answer from SQL results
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

                dbResult = {
                  answer,
                  sql: finalSql ?? undefined,
                  rows: finalRows ?? undefined,
                  rowCount: finalRowCount,
                };
                logger.info(
                  {
                    chatId: existingChat?.id ?? chatId ?? "(new)",
                    databaseId: selectedDatabaseId,
                    iteration,
                    answerLength: answer.length,
                  },
                  "[chat] step 4: SQL answer generated",
                );
                break;
              }

              lastError = validationResult;
            } catch (error) {
              const pgError = error as
                | { code?: string; message?: string }
                | undefined;
              const errorCode = pgError?.code ?? null;
              lastError =
                error instanceof Error ? error.message : String(error);

              logger.error(
                {
                  chatId: existingChat?.id ?? chatId ?? "(new)",
                  databaseId: selectedDatabaseId,
                  iteration,
                  error: lastError,
                  errorCode,
                },
                "[chat] step 4: SQL iteration error",
              );

              if (lastErrorCode !== null && errorCode === lastErrorCode) {
                lastError = `The model keeps failing with the same database error (${errorCode}). Stopping.`;
                break;
              }
              lastErrorCode = errorCode;
            }
          }
        } finally {
          await connection.disconnect();
        }
      }
    }
    onStep?.({
      step: "generating-sql",
      status: "done",
      message: dbResult ? "SQL query ready." : "No SQL query generated.",
    });
  }

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      databaseId: selectedDatabaseId,
      hasDbResult: dbResult !== null,
      sql: dbResult?.sql,
      rowCount: dbResult?.rowCount,
    },
    "[chat] step 4: SQL agent cycle completed",
  );

  // Step 5: Generate the unified response using both document context and DB results
  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      hasDocuments,
      hasDatabases,
      hasDbResult: dbResult !== null,
      documentContextLength: documentContext.length,
      databaseContextLength: databaseContext.length,
    },
    "[chat] step 5: unified response generation started",
  );

  onStep?.({
    step: "generating-answer",
    status: "running",
    message: "Generating answer",
  });

  const response = await generateUnifiedResponse({
    openai,
    question: trimmedQuestion,
    documentContext,
    databaseContext,
    hasDocuments,
    hasDatabases,
    dbResult,
    historyMessages,
  });

  logger.info(
    {
      chatId: existingChat?.id ?? chatId ?? "(new)",
      answerLength: response.answer.length,
      source: response.source,
      hasTableData: !!response.tableData,
      hasChartData: !!response.chartData,
      hasSql: !!response.sql,
    },
    "[chat] step 5: unified response generated",
  );

  onStep?.({
    step: "generating-answer",
    status: "done",
    message: "Answer generated.",
  });

  // Step 6: Save the message
  onStep?.({
    step: "saving",
    status: "running",
    message: "Saving conversation",
  });
  const resolvedChat =
    existingChat ??
    (await ChatRepository.create(session.userId, trimmedQuestion));
  const message = await ChatRepository.addQAMessage(
    resolvedChat.id,
    trimmedQuestion,
    response.answer,
    chunks,
    {
      chartData: response.chartData,
      tableData: response.tableData,
      sql: response.sql,
      rows: response.rows,
      rowCount: response.rowCount,
      source: response.source,
      databaseName: selectedDatabaseName,
    },
  );

  logger.info(
    { chatId: resolvedChat.id, messageId: message.id, source: response.source },
    "[chat] step 6: message saved",
  );

  onStep?.({
    step: "saving",
    status: "done",
    message: "Conversation saved.",
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/chat");

  logger.info(
    { chatId: resolvedChat.id, messageId: message.id, source: response.source },
    "[chat] sendChatMessage completed",
  );

  onStep?.({
    step: "completed",
    status: "done",
    message: "Completed",
    result: {
      chat: { id: resolvedChat.id, title: resolvedChat.title },
      message: {
        ...message,
        answer: response.answer,
        tableData: response.tableData,
        chartData: response.chartData,
        source: response.source,
        sql: response.sql,
        rows: response.rows,
        rowCount: response.rowCount,
      },
    },
  });

  return {
    chat: { id: resolvedChat.id, title: resolvedChat.title },
    message: {
      ...message,
      answer: response.answer,
      tableData: response.tableData,
      chartData: response.chartData,
      source: response.source,
      sql: response.sql,
      rows: response.rows,
      rowCount: response.rowCount,
    },
  };
}

async function generateUnifiedResponse({
  openai,
  question,
  documentContext,
  databaseContext,
  hasDocuments,
  hasDatabases,
  dbResult,
  historyMessages,
}: {
  openai: OpenAI;
  question: string;
  documentContext: string;
  databaseContext: string;
  hasDocuments: boolean;
  hasDatabases: boolean;
  dbResult: {
    answer?: string;
    sql?: string;
    rows?: Record<string, unknown>[];
    rowCount?: number;
    error?: string;
  } | null;
  historyMessages: { role: "user" | "assistant"; content: string }[];
}): Promise<ChatResponse> {
  logger.info(
    {
      questionLength: question.length,
      hasDocuments,
      hasDatabases,
      documentContextLength: documentContext.length,
      databaseContextLength: databaseContext.length,
      historyMessagesCount: historyMessages.length,
      hasDbResult: dbResult !== null,
    },
    "[chat] generateUnifiedResponse called",
  );
  const systemPrompt = `
You are an expert conversational analytics assistant for ERP systems. Your job is to answer user questions using information from uploaded documents and/or a connected database.

AVAILABLE CONTEXT:
${hasDocuments ? `DOCUMENTS:\n${documentContext}\n\n` : ""}
${hasDatabases ? `DATABASE:\n${databaseContext}\n\n` : ""}

INSTRUCTIONS:
1. Answer the user's question using ONLY the provided context. Do not invent information.
2. If the answer cannot be found in any of the provided sources, respond exactly with: "${NO_INFO_ANSWER}"
3. Always try to present the answer in a table format when the data is tabular or can be structured.
4. Always generate chart data (bar, line, pie) when possible. Even if the answer comes only from documents, extract tabular data from the text and structure it for charts.
5. If the data cannot be presented as statistics but a database is available, generate a SQL query to fetch related information and display it.
6. Generate a SHORT, DESCRIPTIVE TITLE for the charts (not the same as the user's question). The title should summarize what the charts show.
7. Respond with a JSON object with the following structure:
   {
     "answer": "Your answer text (can include markdown tables)",
     "source": "documents" | "database" | "both" | "none",
     "tableData": [array of objects with string/number values, or null],
     "chartData": {
       "title": "short descriptive chart title",
       "xKey": "column name for x axis",
       "yKey": "column name for y axis",
       "xLabel": "human readable x axis label",
       "yLabel": "human readable y axis label",
       "rows": [array of data rows]
     } | null,
     "sql": "SQL query if one was executed, or null",
     "rows": "raw query results if any, or null",
     "rowCount": number of rows or null
   }

Be meticulous. Do not hallucinate. If no data is available for charts, set chartData to null.
`;

  const completion = await openai.chat.completions.create({
    model: process.env.PRIMARY_MODEL!,
    temperature: 0.2,
    messages: [
      { role: "system", content: systemPrompt },
      ...historyMessages,
      {
        role: "user",
        content: `User question: ${question}\n\n${
          dbResult?.answer ? `Database query result: ${dbResult.answer}\n` : ""
        }Respond with the JSON object described above.`,
      },
    ],
  });

  const rawContent = completion.choices[0]?.message?.content?.trim() || "";

  logger.info(
    {
      model: process.env.PRIMARY_MODEL,
      rawContentLength: rawContent.length,
      rawContentPreview: rawContent.slice(0, 200),
    },
    "[chat] generateUnifiedResponse: OpenAI response received",
  );

  // Try to parse JSON from the response
  let parsed: ChatResponse;
  try {
    // Extract JSON from markdown code blocks if present
    const jsonMatch = rawContent.match(/```(?:json)?\s*\n([\s\S]*?)\n```/i);
    const jsonStr = jsonMatch ? jsonMatch[1] : rawContent;
    parsed = JSON.parse(jsonStr);
    logger.info(
      {
        source: parsed.source,
        hasTableData: !!parsed.tableData,
        hasChartData: !!parsed.chartData,
        hasSql: !!parsed.sql,
      },
      "[chat] generateUnifiedResponse: JSON parsed successfully",
    );
  } catch {
    logger.warn(
      { rawContentLength: rawContent.length },
      "[chat] generateUnifiedResponse: JSON parse failed, using fallback",
    );
    // Fallback: wrap the raw text as an answer
    parsed = {
      answer: rawContent,
      source:
        hasDocuments && hasDatabases
          ? "both"
          : hasDocuments
            ? "documents"
            : "database",
      tableData: undefined,
      chartData: undefined,
      sql: dbResult?.sql,
      rows: dbResult?.rows,
      rowCount: dbResult?.rowCount,
    };
  }

  // Ensure source is set correctly
  if (!parsed.source) {
    parsed.source =
      hasDocuments && hasDatabases
        ? "both"
        : hasDocuments
          ? "documents"
          : "database";
  }

  // Merge DB results if not already present
  if (dbResult && !parsed.sql) {
    parsed.sql = dbResult.sql;
    parsed.rows = dbResult.rows;
    parsed.rowCount = dbResult.rowCount;
  }

  logger.info(
    {
      source: parsed.source,
      answerLength: parsed.answer.length,
      hasTableData: !!parsed.tableData,
      hasChartData: !!parsed.chartData,
      hasSql: !!parsed.sql,
    },
    "[chat] generateUnifiedResponse completed",
  );

  return parsed;
}
