import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { categories } from "@/features/study-workspace/categories";

export type DB = Database.Database;
export const timestamp = () => new Date().toISOString();
export function initialize(db: DB) {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(
    `CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);`,
  );
  const applied = db.prepare("SELECT version FROM migrations WHERE version=1");
  if (!applied.get()) {
    db.transaction(() => {
      if (applied.get()) return;
      db.exec(`
   CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL);
   CREATE TABLE topics (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id),title TEXT NOT NULL,priority INTEGER NOT NULL DEFAULT 2 CHECK(priority BETWEEN 1 AND 3),completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN(0,1)),notes TEXT NOT NULL DEFAULT '',due_at TEXT,source TEXT NOT NULL,tags TEXT NOT NULL DEFAULT '[]',version INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
   CREATE TABLE questions (id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),question TEXT NOT NULL,answer TEXT NOT NULL DEFAULT '',tradeoffs TEXT NOT NULL DEFAULT '',failure_modes TEXT NOT NULL DEFAULT '',rubric TEXT NOT NULL DEFAULT '',tags TEXT NOT NULL DEFAULT '[]',source TEXT NOT NULL,revision_priority INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
   CREATE VIRTUAL TABLE questions_fts USING fts5(question,answer,tradeoffs,failure_modes,tags,content='questions',content_rowid='rowid');
   CREATE TRIGGER questions_ai AFTER INSERT ON questions BEGIN INSERT INTO questions_fts(rowid,question,answer,tradeoffs,failure_modes,tags) VALUES(new.rowid,new.question,new.answer,new.tradeoffs,new.failure_modes,new.tags); END;
   CREATE TRIGGER questions_ad AFTER DELETE ON questions BEGIN INSERT INTO questions_fts(questions_fts,rowid,question,answer,tradeoffs,failure_modes,tags) VALUES('delete',old.rowid,old.question,old.answer,old.tradeoffs,old.failure_modes,old.tags); END;
   CREATE TRIGGER questions_au AFTER UPDATE ON questions BEGIN INSERT INTO questions_fts(questions_fts,rowid,question,answer,tradeoffs,failure_modes,tags) VALUES('delete',old.rowid,old.question,old.answer,old.tradeoffs,old.failure_modes,old.tags); INSERT INTO questions_fts(rowid,question,answer,tradeoffs,failure_modes,tags) VALUES(new.rowid,new.question,new.answer,new.tradeoffs,new.failure_modes,new.tags); END;
   CREATE TABLE flashcards (id TEXT PRIMARY KEY,question_id TEXT NOT NULL UNIQUE REFERENCES questions(id),repetitions INTEGER NOT NULL DEFAULT 0,ease_factor REAL NOT NULL DEFAULT 2.5,interval_days INTEGER NOT NULL DEFAULT 0,next_review_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE reviews (id TEXT PRIMARY KEY,card_id TEXT NOT NULL REFERENCES flashcards(id),rating TEXT NOT NULL,explanation TEXT NOT NULL,previous_schedule TEXT NOT NULL,next_schedule TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE materials (id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,category_id TEXT NOT NULL REFERENCES categories(id),content TEXT NOT NULL,source TEXT NOT NULL,updated_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE material_versions (id INTEGER PRIMARY KEY,material_id TEXT NOT NULL REFERENCES materials(id),content TEXT NOT NULL,title TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE mocks (id TEXT PRIMARY KEY,started_at TEXT NOT NULL,expires_at TEXT NOT NULL,submitted_at TEXT,score REAL,version INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE mock_items (mock_id TEXT NOT NULL REFERENCES mocks(id),position INTEGER NOT NULL,question_id TEXT NOT NULL REFERENCES questions(id),category_id TEXT NOT NULL REFERENCES categories(id),prompt TEXT NOT NULL,answer TEXT NOT NULL,tradeoffs TEXT NOT NULL,failure_modes TEXT NOT NULL,rubric TEXT NOT NULL,tags TEXT NOT NULL,response TEXT NOT NULL DEFAULT '',self_score INTEGER CHECK(self_score BETWEEN 0 AND 5),PRIMARY KEY(mock_id,position));
   CREATE TABLE activity (id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity_id TEXT NOT NULL,detail TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE imports (id TEXT PRIMARY KEY,source TEXT NOT NULL,record_count INTEGER NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE legacy_sources (path TEXT PRIMARY KEY,encoding TEXT NOT NULL,content TEXT NOT NULL);
   CREATE TABLE legacy_commits (sha TEXT PRIMARY KEY,date TEXT NOT NULL,author TEXT NOT NULL,message TEXT NOT NULL);
   CREATE TABLE legacy_records (id TEXT PRIMARY KEY,import_id TEXT NOT NULL REFERENCES imports(id),record_key TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL);
   CREATE TABLE notifications (id TEXT PRIMARY KEY,channel TEXT NOT NULL,status TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE reminder_runs (id TEXT PRIMARY KEY,created_at TEXT NOT NULL);
   CREATE INDEX flashcards_due ON flashcards(next_review_at);
   CREATE INDEX topics_due ON topics(due_at,completed);
   CREATE INDEX activity_created ON activity(created_at);
   CREATE INDEX mock_items_question ON mock_items(question_id);
  `);
      for (const c of categories)
        db.prepare("INSERT INTO categories VALUES (?,?)").run(c.id, c.name);
      db.prepare("INSERT INTO settings VALUES (1,?)").run(
        JSON.stringify({
          daily_minutes: 30,
          timezone: "Asia/Kolkata",
          reminder_hour: 9,
          desktop_enabled: true,
          slack_enabled: false,
        }),
      );
      db.prepare("INSERT INTO migrations VALUES (1,?)").run(timestamp());
    }).immediate();
  }
  return db;
}
const globalDB = globalThis as unknown as { arch90DB?: DB };
export function databasePath(): string {
  return path.resolve(
    /* turbopackIgnore: true */ process.env.ARCH90_DB_PATH ||
      path.join(process.cwd(), "data", "arch90.sqlite"),
  );
}
export function getDB(): DB {
  if (!globalDB.arch90DB) {
    const file = databasePath();
    mkdirSync(path.dirname(file), { recursive: true });
    globalDB.arch90DB = initialize(new Database(file));
  }
  return globalDB.arch90DB;
}
