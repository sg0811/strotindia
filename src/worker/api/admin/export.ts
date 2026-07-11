import type { Env } from "../../lib/env";
import { requireAdmin } from "../../lib/auth";
import { jsonResponse } from "../../lib/validate";

const TABLES: Record<string, { sql: string; filename: string }> = {
  offers: {
    sql: `SELECT reference_number, giver_name, mobile_number, city, locality, quantity_range, condition, status, created_at FROM resource_offers ORDER BY created_at DESC;`,
    filename: "strot-offers.csv",
  },
  requests: {
    sql: `SELECT reference_number, student_name, mobile_number, city, locality, school_name, current_class, stream, status, verification_status, created_at FROM resource_requests ORDER BY created_at DESC;`,
    filename: "strot-requests.csv",
  },
  schools: {
    sql: `SELECT reference_number, school_name, coordinator_name, mobile_number, email, city, locality, status, created_at FROM school_partners ORDER BY created_at DESC;`,
    filename: "strot-schools.csv",
  },
  volunteers: {
    sql: `SELECT reference_number, name, mobile_number, city, locality, availability, status, created_at FROM volunteers ORDER BY created_at DESC;`,
    filename: "strot-volunteers.csv",
  },
};

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

export async function handleExport(request: Request, env: Env, entity: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const config = TABLES[entity];
  if (!config) return jsonResponse({ ok: false, error: "Unknown export type" }, 400);

  const { results } = await env.DB.prepare(config.sql).all();
  const csv = toCsv(results as Record<string, unknown>[]);

  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${config.filename}"`,
    },
  });
}
