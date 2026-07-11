import type { Env } from "../lib/env";
import { generateReferenceNumber } from "../lib/referenceNumber";
import {
  collectMulti,
  jsonResponse,
  optionalString,
  requireConsent,
  requireMobile,
  requireOneOf,
  requireString,
  ValidationError,
} from "../lib/validate";
import { CITIES, VOLUNTEER_CONTRIBUTION_AREAS, VOLUNTEER_AVAILABILITY, CONSENT_TEXT_VERSION } from "../../shared/formOptions";
import { notifyAdminOfSubmission } from "../lib/email";

export async function handleCreateVolunteer(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: "Could not read form data" }, 400);
  }

  try {
    const name = requireString(form, "name", 120);
    const mobileNumber = requireMobile(form);
    const city = requireOneOf(form, "city", CITIES);
    const locality = requireString(form, "locality", 120);
    const contributionAreas = collectMulti(form, "contribution_areas", VOLUNTEER_CONTRIBUTION_AREAS);
    const availability = requireOneOf(form, "availability", VOLUNTEER_AVAILABILITY);
    const note = optionalString(form, "note", 2000);
    requireConsent(form);

    if (contributionAreas.length === 0) {
      throw new ValidationError("Select at least one way you'd like to contribute");
    }

    const referenceNumber = await generateReferenceNumber(env.DB, "volunteer");

    const consentResult = await env.DB.prepare(
      `INSERT INTO consent_records (entity_type, entity_id, consent_text_version) VALUES ('volunteer', 0, ?) RETURNING id;`
    )
      .bind(CONSENT_TEXT_VERSION)
      .first<{ id: number }>();
    const consentId = consentResult?.id ?? null;

    const result = await env.DB.prepare(
      `INSERT INTO volunteers (reference_number, name, mobile_number, city, locality, availability, note, status, consent_record_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)
       RETURNING id;`
    )
      .bind(referenceNumber, name, mobileNumber, city, locality, availability, note, consentId)
      .first<{ id: number }>();

    const volunteerId = result?.id;
    if (!volunteerId) {
      throw new Error("Failed to create volunteer record");
    }

    if (consentId) {
      await env.DB.prepare(`UPDATE consent_records SET entity_id = ? WHERE id = ?;`).bind(volunteerId, consentId).run();
    }

    await Promise.all(
      contributionAreas.map((value) =>
        env.DB.prepare(`INSERT INTO volunteer_contribution_areas (volunteer_id, value) VALUES (?, ?);`).bind(volunteerId, value).run()
      )
    );

    await env.DB.prepare(
      `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, note) VALUES ('volunteer', ?, NULL, 'Submitted', 'Created via public form');`
    )
      .bind(volunteerId)
      .run();

    await notifyAdminOfSubmission(env, "volunteer", referenceNumber, [
      `${name} · ${mobileNumber} · ${city}, ${locality}`,
      `${contributionAreas.join(", ")} — ${availability}`,
    ]);

    return jsonResponse({ ok: true, referenceNumber });
  } catch (err) {
    if (err instanceof ValidationError) {
      return jsonResponse({ ok: false, error: err.message }, 400);
    }
    console.error("volunteer submission failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong on our end. Please try again." }, 500);
  }
}
