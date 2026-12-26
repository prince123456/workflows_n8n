import { readFileSync } from 'node:fs';
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
let run;
export async function connect() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    pg.types.setTypeParser(1082, v => v); // DATE as YYYY-MM-DD
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, idleTimeoutMillis: 20000 });
    pool.on('error', e => console.error('db idle error', e.message));
    run = (s, p) => pool.query(s, p);
    await pool.query(schema);
  } else {
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is required');
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite({ parsers: { 1082: v => v } });
    await lite.exec(schema);
    run = async (s, p) => { const r = await lite.query(s, p); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; };
  }
}
export const q = async (s, p = []) => (await run(s, p)).rows;
export const one = async (s, p = []) => (await run(s, p)).rows[0];
export const count = async (s, p = []) => (await run(s, p)).rowCount;
