import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireAdmin } from "../../lib/auth";

const MATCH_STATUSES = ["Proposed", "Contacting Parties", "Confirmed", "Handover Scheduled", "Completed", "Cancelled"] as const;

export async function handleListMatches(request: Request, env: Env): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const { results } = await env.DB.prepare(
    `SELECT m.id, m.status, m.notes, m.created_at,
            o.reference_number as offer_ref, o.giver_name,
            r.reference_number as request_ref, r.student_name
     FROM matches m
     JOIN resource_offers o ON o.id = m.offer_id
     JOIN resource_requests r ON r.id = m.request_id
     ORDER BY m.created_at DESC LIMIT 100;`
  ).all();

  return jsonResponse({ ok: true, matches: results });
}

export async function handleCreateMatch(request: Request, env: Env): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { offerRef?: string; requestRef?: string; notes?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const offerRef = (body.offerRef || "").trim();
    const requestRef = (body.requestRef || "").trim();
    if (!offerRef || !requestRef) throw new ValidationError("Both an offer and a request reference are required");

    const offer = await env.DB.prepare(`SELECT id, status FROM resource_offers WHERE reference_number = ?;`).bind(offerRef).first<{
      id: number;
      status: string;
    }>();
    if (!offer) throw new ValidationError("Offer not found");

    const req = await env.DB.prepare(`SELECT id, status FROM resource_requests WHERE reference_number = ?;`).bind(requestRef).first<{
      id: number;
      status: string;
    }>();
    if (!req) throw new ValidationError("Request not found");

    const match = await env.DB.prepare(
      `INSERT INTO matches (offer_id, request_id, status, notes, created_by_admin_id) VALUES (?, ?, 'Proposed', ?, ?) RETURNING id;`
    )
      .bind(offer.id, req.id, body.notes ?? null, session.adminId)
      .first<{ id: number }>();

    await env.DB.prepare(`UPDATE resource_offers SET status = 'Potential Match', updated_at = datetime('now') WHERE id = ?;`)
      .bind(offer.id)
      .run();
    await env.DB.prepare(`UPDATE resource_requests SET status = 'Potential Match', updated_at = datetime('now') WHERE id = ?;`)
      .bind(req.id)
      .run();

    await Promise.all([
      env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('offer', ?, ?, 'Potential Match', ?, 'Matched via admin panel');`
      )
        .bind(offer.id, offer.status, session.adminId)
        .run(),
      env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('request', ?, ?, 'Potential Match', ?, 'Matched via admin panel');`
      )
        .bind(req.id, req.status, session.adminId)
        .run(),
    ]);

    return jsonResponse({ ok: true, matchId: match?.id });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("create match failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export async function handleUpdateMatch(request: Request, env: Env, matchId: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const id = Number(matchId);
  if (!Number.isInteger(id)) return jsonResponse({ ok: false, error: "Invalid match id" }, 400);

  let body: {
    status?: string;
    notes?: string;
    handover?: { scheduledAt?: string; locationNote?: string; identityChecked?: boolean; documentType?: string; checkedBy?: string; notes?: string };
  };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const match = await env.DB.prepare(`SELECT id, offer_id, request_id, status FROM matches WHERE id = ?;`).bind(id).first<{
      id: number;
      offer_id: number;
      request_id: number;
      status: string;
    }>();
    if (!match) throw new ValidationError("Match not found");

    if (body.status) {
      if (!(MATCH_STATUSES as readonly string[]).includes(body.status)) throw new ValidationError("Invalid status");
      await env.DB.prepare(`UPDATE matches SET status = ?, notes = COALESCE(?, notes) WHERE id = ?;`)
        .bind(body.status, body.notes ?? null, id)
        .run();

      if (body.status === "Completed") {
        await env.DB.prepare(`UPDATE resource_offers SET status = 'Completed', updated_at = datetime('now') WHERE id = ?;`)
          .bind(match.offer_id)
          .run();
        await env.DB.prepare(`UPDATE resource_requests SET status = 'Fulfilled', updated_at = datetime('now') WHERE id = ?;`)
          .bind(match.request_id)
          .run();
      }
    }

    if (body.handover) {
      const h = body.handover;
      const existing = await env.DB.prepare(`SELECT id FROM handover_records WHERE match_id = ?;`).bind(id).first<{ id: number }>();
      if (existing) {
        await env.DB.prepare(
          `UPDATE handover_records SET scheduled_at = COALESCE(?, scheduled_at), location_note = COALESCE(?, location_note),
           identity_checked = COALESCE(?, identity_checked), document_type = COALESCE(?, document_type),
           checked_by = COALESCE(?, checked_by), verification_date = datetime('now'), notes = COALESCE(?, notes)
           WHERE id = ?;`
        )
          .bind(
            h.scheduledAt ?? null,
            h.locationNote ?? null,
            h.identityChecked === undefined ? null : h.identityChecked ? 1 : 0,
            h.documentType ?? null,
            h.checkedBy ?? null,
            h.notes ?? null,
            existing.id
          )
          .run();
      } else {
        await env.DB.prepare(
          `INSERT INTO handover_records (match_id, scheduled_at, location_note, identity_checked, document_type, checked_by, verification_date, notes)
           VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?);`
        )
          .bind(
            id,
            h.scheduledAt ?? null,
            h.locationNote ?? null,
            h.identityChecked ? 1 : 0,
            h.documentType ?? null,
            h.checkedBy ?? null,
            h.notes ?? null
          )
          .run();
      }
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("update match failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export { MATCH_STATUSES };
