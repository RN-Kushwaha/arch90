import {
  createClient,
  type Client,
  type InValue,
  type Transaction,
} from "@libsql/client";
import { getDB, type DB } from "@/lib/db/sqlite";

type Row = Record<string, unknown>;
export interface Query {
  all(sql: string, ...args: InValue[]): Promise<Row[]>;
  get(sql: string, ...args: InValue[]): Promise<Row | undefined>;
  run(sql: string, ...args: InValue[]): Promise<{ changes: number }>;
}
export interface Store {
  read<T>(work: (db: Query) => Promise<T>): Promise<T>;
  write<T>(work: (db: Query) => Promise<T>): Promise<T>;
}

export function libsqlQuery(connection: Client | Transaction): Query {
  return {
    async all(sql, ...args) {
      return (await connection.execute({ sql, args })).rows;
    },
    async get(sql, ...args) {
      return (await connection.execute({ sql, args })).rows[0];
    },
    async run(sql, ...args) {
      return {
        changes: (await connection.execute({ sql, args })).rowsAffected,
      };
    },
  };
}

export function hostedStore(client: Client): Store {
  async function run<T>(
    mode: "read" | "write",
    work: (db: Query) => Promise<T>,
  ) {
    const transaction = await client.transaction(mode);
    try {
      const result = await work(libsqlQuery(transaction));
      await transaction.commit();
      return result;
    } finally {
      // Closing an open transaction rolls it back if work or commit failed.
      transaction.close();
    }
  }
  return {
    read: (work) => run("read", work),
    write: (work) => run("write", work),
  };
}

const localStores = new WeakMap<DB, Store>();
export function localStore(database: DB): Store {
  const existing = localStores.get(database);
  if (existing) return existing;

  const query: Query = {
    async all(sql, ...args) {
      return database.prepare(sql).all(...args) as Row[];
    },
    async get(sql, ...args) {
      return database.prepare(sql).get(...args) as Row | undefined;
    },
    async run(sql, ...args) {
      return database.prepare(sql).run(...args);
    },
  };
  // Connections are shared locally, so statements from two requests must
  // never interleave inside an open transaction.
  let tail: Promise<unknown> = Promise.resolve();
  function run<T>(begin: string, work: (db: Query) => Promise<T>): Promise<T> {
    const pending = tail.then(async () => {
      database.exec(begin);
      try {
        const result = await work(query);
        database.exec("COMMIT");
        return result;
      } catch (error) {
        if (database.inTransaction) database.exec("ROLLBACK");
        throw error;
      }
    });
    tail = pending.catch(() => undefined);
    return pending;
  }

  const store: Store = {
    read: (work) => run("BEGIN", work),
    write: (work) => run("BEGIN IMMEDIATE", work),
  };
  localStores.set(database, store);
  return store;
}

let remote: Store | undefined;
export function isHosted() {
  return Boolean(
    process.env.VERCEL ||
    process.env.TURSO_DATABASE_URL ||
    process.env.TURSO_AUTH_TOKEN,
  );
}
export function createHostedClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !/^(libsql|https):\/\//.test(url) || !authToken)
    throw new Error(
      "Hosted SQLite requires TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.",
    );
  return createClient({ url, authToken });
}

export function getStore(): Store {
  return isHosted() ? (remote ??= hostedStore(createHostedClient())) : localStore(getDB());
}
