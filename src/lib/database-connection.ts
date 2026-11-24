import { getSession } from "@/lib/auth/session";
import { DataBaseRepository } from "@/db/data-bases";
import { DataBaseDescriptionChunkRepository } from "@/db/database-description-chunks";
import { encryptDatabaseUrl } from "@/lib/db-encryption";
import { PostgresConnection } from "@/lib/postgres-connection";
import { logger } from "@/lib/logger";
import {
  ProcessingEvent,
  STEP_LABELS,
} from "@/lib/processing-progress";
import { processDatabaseDescriptionWithProgress } from "@/lib/database-description";

type DbConnectionProgress = (event: ProcessingEvent) => void;

function emit(
  progress: DbConnectionProgress | undefined,
  event: ProcessingEvent,
) {
  try {
    progress?.(event);
  } catch {
    // El stream SSE ya fue cerrado (cliente se desconectó).
    // Ignorar el error para no fallar la conexión de base de datos.
  }
  logger.debug(
    { step: event.step, status: event.status, message: event.message },
    "database connection processing progress",
  );
}

export interface ConnectDatabaseResult {
  success: boolean;
  database: {
    id: string;
    name: string | null;
    connectedAt: Date;
  };
  descriptionProcessed: boolean;
}

/**
 * Connects to a user database, saves the encrypted connection, and generates
 * the schema description with embeddings, emitting progress events so the
 * client can render a step-by-step status (e.g. "Connecting to database...",
 * "Fetching database schema...", "Generating chunks...", ...).
 */
export async function connectDatabaseWithProgress(
  url: string,
  name: string | null,
  progress?: DbConnectionProgress,
): Promise<ConnectDatabaseResult> {
  const session = await getSession();
  if (!session) {
    throw new Error("Your session has expired. Please log in again.");
  }

  if (!url || !url.trim()) {
    throw new Error("Database URL is required.");
  }

  const trimmedUrl = url.trim();

  if (
    !trimmedUrl.startsWith("postgres://") &&
    !trimmedUrl.startsWith("postgresql://")
  ) {
    throw new Error(
      "Only PostgreSQL URLs (postgres:// or postgresql://) are supported.",
    );
  }

  if (await DataBaseRepository.existsByUrlAndUser(trimmedUrl, session.userId)) {
    throw new Error("This database is already connected.");
  }

  emit(progress, {
    step: "validating",
    status: "running",
    message: STEP_LABELS.validating,
    progress: 5,
  });

  emit(progress, {
    step: "validating",
    status: "done",
    message: "URL validated.",
    progress: 8,
  });

  // Test the connection and inspect the schema before saving.
  const connection = new PostgresConnection();
  try {
    emit(progress, {
      step: "connecting",
      status: "running",
      message: STEP_LABELS.connecting,
      progress: 15,
    });
    await connection.connect(trimmedUrl);
    await connection.getSchema();

    emit(progress, {
      step: "connecting",
      status: "done",
      message: "Connected to database.",
      progress: 20,
    });

    emit(progress, {
      step: "fetching-schema",
      status: "running",
      message: STEP_LABELS["fetching-schema"],
      progress: 25,
    });

    const tables = await connection.getSchema();
    logger.info(
      { tableCount: tables.length },
      "Database schema fetched for connection",
    );

    emit(progress, {
      step: "fetching-schema",
      status: "done",
      message: `Found ${tables.length} table(s).`,
      progress: 30,
    });
  } catch (error) {
    logger.error({ err: error }, "Failed to connect to database");
    throw new Error(
      `Could not connect to the database: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  } finally {
    await connection.disconnect();
  }

  // Encrypt and save the connection.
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
    throw new Error("Could not save the database connection.");
  }

  emit(progress, {
    step: "saving-database",
    status: "done",
    message: STEP_LABELS["saving-database"],
    progress: 40,
  });

  // Generate and store database description chunks for vector search.
  let descriptionProcessed = false;
  try {
    const connectionForDescription = new PostgresConnection();
    try {
      await connectionForDescription.connect(trimmedUrl);
      const tables = await connectionForDescription.getSchema();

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
      const filteredTables = tables.filter(
        (t) =>
          !EXCLUDED_TABLE_PATTERNS.some((pattern) =>
            t.tableName.toLowerCase().includes(pattern),
          ),
      );

      const schemaDescription = filteredTables
        .map((table) => `Table: ${table.tableName}`)
        .join("\n");

      await processDatabaseDescriptionWithProgress({
        dataBaseId: database.id,
        schemaDescription,
        relationshipsDescription: "",
        progress: (event) => {
          // Remap database-description steps into the overall sequence and
          // shift progress into the 40-90 band.
          const remapped: ProcessingEvent = {
            ...event,
            progress:
              event.progress != null
                ? 40 + Math.round((event.progress / 100) * 50)
                : undefined,
          };
          emit(progress, remapped);
        },
      });

      descriptionProcessed = true;
    } finally {
      await connectionForDescription.disconnect();
    }
  } catch (error) {
    // Si la generación de vectores falla, deshacemos la creación de la BD
    // y sus chunks para que no queden datos huérfanos.
    logger.error(
      { err: error, databaseId: database.id },
      "Failed to generate database description, rolling back",
    );
    try {
      await DataBaseDescriptionChunkRepository.deleteByDataBaseId(
        database.id,
      );
    } catch {
      // Ignorar errores al limpiar chunks; lo importante es eliminar la BD.
    }
    try {
      await DataBaseRepository.deleteByIdAndUser(database.id, session.userId);
    } catch (deleteError) {
      logger.error(
        { err: deleteError, databaseId: database.id },
        "Failed to rollback database connection",
      );
    }
    throw new Error("No fue posible agregar la BD.");
  }

  emit(progress, {
    step: "completed",
    status: "done",
    message: "Processing completed.",
    progress: 100,
    result: { success: true, database, descriptionProcessed },
  });

  return { success: true, database, descriptionProcessed };
}
