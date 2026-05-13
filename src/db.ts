import { Database } from "bun:sqlite";

let db: Database;

export function initDb(path: string = "conferants.db") {
  db = new Database(path);
  db.query(`
    CREATE TABLE IF NOT EXISTS conferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_thread_id TEXT UNIQUE
    )
  `).run();
}

export function insertConference(slackThreadId: string): number {
  const query = db.query(`INSERT INTO conferences (slack_thread_id) VALUES ($threadId) RETURNING id`);
  const result = query.get({ $threadId: slackThreadId }) as { id: number };
  return result.id;
}

export function getConference(id: number): any {
  return db.query(`SELECT * FROM conferences WHERE id = $id`).get({ $id: id });
}
