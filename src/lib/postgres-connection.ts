import { Pool } from "pg";
import { logger } from "@/lib/logger";

const MAX_ROWS = 500;
const QUERY_TIMEOUT_MS = 30000;

export interface ColumnInfo {
  tableName: string;
  columnName: string;
  dataType: string;
  isNullable: boolean;
}

export interface TableInfo {
  tableName: string;
  columns: ColumnInfo[];
}

export interface ForeignKeyInfo {
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
}

export class PostgresConnection {
  private pool: Pool | null = null;

  async connect(connectionString: string): Promise<void> {
    if (this.pool) {
      await this.disconnect();
    }

    this.pool = new Pool({
      connectionString,
      ssl: false,
      connectionTimeoutMillis: 10000,
    });

    // Verify connection works
    const client = await this.pool.connect();
    try {
      await client.query("SELECT 1");
    } finally {
      client.release();
    }

    logger.info(
      { connectionString: this.maskUrl(connectionString) },
      "Connected to user database",
    );
  }

  async disconnect(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  async getSchema(): Promise<TableInfo[]> {
    if (!this.pool) {
      throw new Error("Not connected to a database");
    }

    const client = await this.pool.connect();
    try {
      const result = await client.query<{
        table_name: string;
        column_name: string;
        data_type: string;
        is_nullable: string;
      }>(
        `
        SELECT
          table_name,
          column_name,
          data_type,
          is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public'
        ORDER BY table_name, ordinal_position
        `,
      );

      const tables = new Map<string, TableInfo>();
      for (const row of result.rows) {
        if (!tables.has(row.table_name)) {
          tables.set(row.table_name, {
            tableName: row.table_name,
            columns: [],
          });
        }
        tables.get(row.table_name)!.columns.push({
          tableName: row.table_name,
          columnName: row.column_name,
          dataType: row.data_type,
          isNullable: row.is_nullable === "YES",
        });
      }

      return Array.from(tables.values());
    } finally {
      client.release();
    }
  }

  async getRelationships(): Promise<ForeignKeyInfo[]> {
    if (!this.pool) {
      throw new Error("Not connected to a database");
    }

    const client = await this.pool.connect();
    try {
      const result = await client.query<{
        source_table: string;
        source_column: string;
        target_table: string;
        target_column: string;
      }>(
        `
        SELECT
          kcu.table_name AS source_table,
          kcu.column_name AS source_column,
          ccu.table_name AS target_table,
          ccu.column_name AS target_column
        FROM information_schema.key_column_usage kcu
        JOIN information_schema.referential_constraints rc
          ON kcu.constraint_name = rc.constraint_name
        JOIN information_schema.key_column_usage ccu
          ON ccu.constraint_name = rc.unique_constraint_name
          AND ccu.ordinal_position = kcu.ordinal_position
        WHERE kcu.table_schema = 'public'
          AND ccu.table_schema = 'public'
          AND kcu.column_name IS NOT NULL
          AND ccu.column_name IS NOT NULL
        ORDER BY kcu.table_name, kcu.column_name
        `,
      );

      return result.rows.map((row) => ({
        sourceTable: row.source_table,
        sourceColumn: row.source_column,
        targetTable: row.target_table,
        targetColumn: row.target_column,
      }));
    } finally {
      client.release();
    }
  }

  async executeReadOnlyQuery(sql: string): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    if (!this.pool) {
      throw new Error("Not connected to a database");
    }

    const client = await this.pool.connect();
    try {
      // Set transaction to read-only
      await client.query("BEGIN READ ONLY");
      await client.query(`SET statement_timeout = ${QUERY_TIMEOUT_MS}`);

      const result = await client.query(sql);

      // Limit rows to prevent huge responses
      const rows = result.rows.slice(0, MAX_ROWS);

      await client.query("COMMIT");

      return { rows, rowCount: result.rowCount ?? 0 };
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Ignore rollback errors
      }
      logger.error({ err: error, sql }, "Read-only query execution failed");
      throw error;
    } finally {
      client.release();
    }
  }

  private maskUrl(url: string): string {
    try {
      const parsed = new URL(url);
      if (parsed.password) {
        parsed.password = "***";
      }
      return parsed.toString();
    } catch {
      return "[invalid-url]";
    }
  }
}
