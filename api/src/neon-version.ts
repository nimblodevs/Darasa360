import "./config/load-env.js";
import { sql } from "drizzle-orm";
import { closeDatabase, getDatabase } from "./config/database.js";

try {
  const result = await getDatabase().execute<{ version: string }>(
    sql`SELECT version()`,
  );
  const version = result.rows[0]?.version;
  if (!version) {
    throw new Error("Postgres did not return a version.");
  }

  console.log("Postgres version:", version);
} finally {
  await closeDatabase();
}
