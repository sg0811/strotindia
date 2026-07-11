import type { Env } from "./env";

export interface ListParams {
  status?: string;
  city?: string;
  search?: string;
  page: number;
}

export function parseListParams(url: URL): ListParams {
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  return {
    status: url.searchParams.get("status") || undefined,
    city: url.searchParams.get("city") || undefined,
    search: url.searchParams.get("search") || undefined,
    page,
  };
}

export const PAGE_SIZE = 25;

export async function attachTags(
  db: Env["DB"],
  table: string,
  idColumn: string,
  ids: number[]
): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => "?").join(",");
  const { results } = await db
    .prepare(`SELECT ${idColumn} as id, value FROM ${table} WHERE ${idColumn} IN (${placeholders});`)
    .bind(...ids)
    .all<{ id: number; value: string }>();
  for (const row of results) {
    const list = map.get(row.id) ?? [];
    list.push(row.value);
    map.set(row.id, list);
  }
  return map;
}
