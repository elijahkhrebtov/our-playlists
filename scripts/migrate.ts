import { migrate } from "drizzle-orm/neon-http/migrator";
import { db } from "../db";
migrate(db, { migrationsFolder: "drizzle" })
  .then(() => console.log("Migrations applied"))
  .catch((e) => {
    console.error("Migration failed", e.cause?.code ?? e.name);
    process.exitCode = 1;
  });
