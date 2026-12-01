import { Pool } from "pg";

/**
 * PostgreSQL is optional: without DATABASE_URL the app still works,
 * it just doesn't keep a history of analyses.
 */
let pool: Pool | null = null;

export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pool;
}

export interface AnalysisRow {
  id: number;
  job_title: string;
  score: number;
  created_at: string;
}

export async function saveAnalysis(jobTitle: string, score: number, result: unknown) {
  const db = getPool();
  if (!db) return null;
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO analyses (job_title, score, result) VALUES ($1, $2, $3) RETURNING id",
    [jobTitle, score, JSON.stringify(result)],
  );
  return rows[0].id;
}

export async function listAnalyses(limit = 20): Promise<AnalysisRow[]> {
  const db = getPool();
  if (!db) return [];
  const { rows } = await db.query<AnalysisRow>(
    "SELECT id, job_title, score, created_at FROM analyses ORDER BY created_at DESC LIMIT $1",
    [limit],
  );
  return rows;
}
