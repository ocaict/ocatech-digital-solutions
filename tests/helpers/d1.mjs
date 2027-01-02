// Minimal Cloudflare D1 adapter over Node's built-in SQLite, for tests only.
//
// Implements the same shape the handlers use: prepare/bind/first/all/run and
// batch(). Enough to exercise real SQL against the real schema without deploying.

import { DatabaseSync } from "node:sqlite";

function normaliseRow(row) {
  return row ? { ...row } : null;
}

export function createD1(path = ":memory:") {
  const sqlite = new DatabaseSync(path);

  const prepare = (sql) => {
    const statement = {
      sql,
      params: [],
      bind(...values) {
        statement.params = values;
        return statement;
      },
      async first() {
        const row = sqlite.prepare(sql).get(...statement.params);
        return normaliseRow(row);
      },
      async all() {
        const rows = sqlite.prepare(sql).all(...statement.params);
        return { results: rows.map(normaliseRow), success: true, meta: {} };
      },
      async run() {
        const info = sqlite.prepare(sql).run(...statement.params);
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
    return statement;
  };

  return {
    prepare,
    async batch(statements) {
      sqlite.exec("BEGIN");
      const results = [];
      try {
        for (const statement of statements) {
          // Batch takes prepared statements; re-run them with their bound params.
          const bound = statement?.params ? statement : { sql: statement.sql, params: [] };
          const info = sqlite.prepare(bound.sql).run(...(bound.params || []));
          results.push({
            success: true,
            meta: {
              changes: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
            },
          });
        }
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
      return results;
    },
    exec(sql) {
      sqlite.exec(sql);
    },
    close() {
      sqlite.close();
    },
    raw: sqlite,
  };
}
