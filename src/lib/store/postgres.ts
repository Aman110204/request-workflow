import { Pool, type PoolClient } from "pg";
import type { Action, Category, HistoryEntry, Priority, RequestItem, Role, Status } from "@/types";
import type { ListFilter, RequestStore } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RequestRow {
  id: string;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: Status;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

interface HistoryRow {
  request_id: string;
  action: Action | "create";
  from_status: Status | null;
  to_status: Status;
  actor_id: string;
  actor_role: Role;
  at: Date;
}

export function createPool(connectionString: string): Pool {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
  // pg lets sslmode in the URL override the ssl option, so strip it and decide here.
  const cleaned = connectionString.replace(/([?&])sslmode=[^&]*&?/, "$1").replace(/[?&]$/, "");
  const pool = new Pool({
    connectionString: cleaned,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    ssl: local || process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
  });
  pool.on("error", (err) => console.error("Postgres pool error", err));
  return pool;
}

function toHistory(row: HistoryRow): HistoryEntry {
  return {
    action: row.action,
    from: row.from_status,
    to: row.to_status,
    by: row.actor_id,
    role: row.actor_role,
    at: row.at.toISOString(),
  };
}

function toItem(row: RequestRow, history: HistoryEntry[]): RequestItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    history,
  };
}

async function insertHistory(client: PoolClient, requestId: string, entry: HistoryEntry): Promise<void> {
  await client.query(
    `insert into request_history (request_id, action, from_status, to_status, actor_id, actor_role, at)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [requestId, entry.action, entry.from, entry.to, entry.by, entry.role, entry.at],
  );
}

/** Production store: Supabase Postgres (or any Postgres) through a server-only connection string. */
export class PostgresStore implements RequestStore {
  constructor(private readonly pool: Pool) {}

  private async withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const result = await work(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private async hydrate(rows: RequestRow[]): Promise<RequestItem[]> {
    if (rows.length === 0) return [];
    const { rows: historyRows } = await this.pool.query<HistoryRow>(
      "select * from request_history where request_id = any($1::uuid[]) order by id",
      [rows.map((row) => row.id)],
    );
    const byRequest = new Map<string, HistoryEntry[]>();
    for (const row of historyRows) {
      const list = byRequest.get(row.request_id) ?? [];
      list.push(toHistory(row));
      byRequest.set(row.request_id, list);
    }
    return rows.map((row) => toItem(row, byRequest.get(row.id) ?? []));
  }

  async insert(item: RequestItem): Promise<RequestItem> {
    await this.withTransaction(async (client) => {
      await client.query(
        `insert into requests (id, title, description, category, priority, status, created_by, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [item.id, item.title, item.description, item.category, item.priority, item.status, item.createdBy, item.createdAt, item.updatedAt],
      );
      for (const entry of item.history) await insertHistory(client, item.id, entry);
    });
    return item;
  }

  async findById(id: string): Promise<RequestItem | null> {
    if (!UUID.test(id)) return null;
    const { rows } = await this.pool.query<RequestRow>("select * from requests where id = $1", [id]);
    const [item] = await this.hydrate(rows);
    return item ?? null;
  }

  async list(filter: ListFilter = {}): Promise<RequestItem[]> {
    const where: string[] = [];
    const params: string[] = [];
    if (filter.createdBy) where.push(`created_by = $${params.push(filter.createdBy)}`);
    if (filter.status) where.push(`status = $${params.push(filter.status)}`);
    if (filter.notStatus) where.push(`status <> $${params.push(filter.notStatus)}`);
    const { rows } = await this.pool.query<RequestRow>(
      `select * from requests ${where.length ? `where ${where.join(" and ")}` : ""} order by seq`,
      params,
    );
    return this.hydrate(rows);
  }

  async applyTransition(id: string, from: Status, to: Status, entry: HistoryEntry): Promise<RequestItem | null> {
    if (!UUID.test(id)) return null;
    const changed = await this.withTransaction(async (client) => {
      // Conditional update: only one of several simultaneous attempts can match `status = from`.
      const result = await client.query(
        "update requests set status = $3, updated_at = $4 where id = $1 and status = $2",
        [id, from, to, entry.at],
      );
      if (result.rowCount === 0) return false;
      await insertHistory(client, id, entry);
      return true;
    });
    return changed ? this.findById(id) : null;
  }

  async reset(): Promise<void> {
    await this.pool.query("truncate request_history, requests restart identity cascade");
  }
}
