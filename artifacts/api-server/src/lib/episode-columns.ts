import { pool } from "@workspace/db";

// Adds episode columns that are newer than the live table. Safe to run on every boot.
// A failure stops the start-up on purpose: the episode queries need these columns.
export async function ensureEpisodeColumns(): Promise<void> {
  await pool.query("ALTER TABLE IF EXISTS episodes ADD COLUMN IF NOT EXISTS youtube_url text");
}
