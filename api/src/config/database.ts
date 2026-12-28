import "./load-env.js";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { logger } from "./logger.js";
import * as schema from "../db/schema.js";

type DatabaseConnection = {
  pool: Pool;
  db: NodePgDatabase<typeof schema>;
};

const connections = new Map<string, DatabaseConnection>();

export function getDatabase(
  connectionString = process.env.DATABASE_URL,
): NodePgDatabase<typeof schema> {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  let connection = connections.get(connectionString);
  if (!connection) {
    const pool = new Pool({ connectionString });
    pool.on("error", (error) => {
      logger.error({ err: error }, "Postgres pool error");
    });
    connection = { pool, db: drizzle(pool, { schema }) };
    connections.set(connectionString, connection);
  }

  return connection.db;
}

export async function closeDatabase(): Promise<void> {
  const pools = Array.from(connections.values(), ({ pool }) => pool);
  connections.clear();
  await Promise.all(pools.map((pool) => pool.end()));
}
