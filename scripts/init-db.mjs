// Creates the analyses table. Run once: npm run db:init
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL first (see .env.example).");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false },
});

await client.connect();
await client.query(`
  CREATE TABLE IF NOT EXISTS analyses (
    id         SERIAL PRIMARY KEY,
    job_title  TEXT NOT NULL,
    score      INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    result     JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS analyses_created_at_idx ON analyses (created_at DESC);
`);
await client.end();
console.log("Database ready.");
