import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db, sql } from "./client.js";

// Path is relative to the project root (cwd), where npm scripts run
await migrate(db, { migrationsFolder: "src/db/migrations" });
await sql.end();
console.log("Migrations applied");