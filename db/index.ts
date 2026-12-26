import { drizzle } from "drizzle-orm/neon-http";
const connection = process.env.NEON_CONN_STRING;
if (!connection) throw Error("Missing NEON_CONN_STRING");
export const db = drizzle({ connection, casing: "snake_case" });
