import type { Logger } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { logger } from "@/lib/logger";

const drizzleLogger: Logger = {
  logQuery: (query, params) => {
    logger.debug({ query, params }, "sql");
  },
};

export const db = drizzle({
  connection: {
    connectionString: process.env.DATABASE_URL!,
    ssl: false,
  },
  logger: drizzleLogger,
});
