import type { Env } from "../../lib/env";
import { requireAdmin } from "../../lib/auth";
import { jsonResponse } from "../../lib/validate";

export async function handleGetImage(request: Request, env: Env, imageId: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const id = Number(imageId);
  if (!Number.isInteger(id)) return jsonResponse({ ok: false, error: "Invalid image id" }, 400);

  const row = await env.DB.prepare(`SELECT r2_object_key, mime_type FROM resource_images WHERE id = ?;`)
    .bind(id)
    .first<{ r2_object_key: string; mime_type: string }>();
  if (!row) return jsonResponse({ ok: false, error: "Image not found" }, 404);

  const object = await env.RESOURCE_IMAGES.get(row.r2_object_key);
  if (!object) return jsonResponse({ ok: false, error: "Image file missing" }, 404);

  return new Response(object.body, {
    headers: {
      "content-type": row.mime_type,
      "cache-control": "private, max-age=300",
    },
  });
}
