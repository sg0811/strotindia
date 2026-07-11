import type { Env } from "./env";

const PREFIXES = {
  offer: "O",
  request: "R",
  school: "S",
  volunteer: "V",
} as const;

export type ReferenceEntity = keyof typeof PREFIXES;

export async function generateReferenceNumber(db: Env["DB"], entity: ReferenceEntity): Promise<string> {
  const year = new Date().getFullYear();
  const result = await db
    .prepare(
      `INSERT INTO reference_counters (entity_type, year, last_number) VALUES (?, ?, 1)
       ON CONFLICT(entity_type, year) DO UPDATE SET last_number = last_number + 1
       RETURNING last_number;`
    )
    .bind(entity, year)
    .first<{ last_number: number }>();

  const seq = result?.last_number ?? 1;
  const padded = String(seq).padStart(4, "0");
  return `STROT-${PREFIXES[entity]}-${year}-${padded}`;
}
