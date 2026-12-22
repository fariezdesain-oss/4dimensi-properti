import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Gunakan WebSocket di lingkungan Node lokal bila tersedia agar Pool Neon berjalan konsisten
if (typeof WebSocket !== "undefined") {
  neonConfig.webSocketConstructor = WebSocket;
}

const FALLBACK_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:5432/data_properti_placeholder";

const connectionString =
  process.env.DATABASE_URL?.trim() || FALLBACK_DATABASE_URL;

export const isDatabaseConfigured = Boolean(process.env.DATABASE_URL?.trim());

const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 10_000,
});

export const db = drizzle({ client: pool, schema });

export type Database = typeof db;

