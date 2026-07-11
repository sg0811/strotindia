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
import { CITIES, SCHOOL_PARTICIPATION_TYPES, CONSENT_TEXT_VERSION } from "../../shared/formOptions";
import { notifyAdminOfSubmission } from "../lib/email";

export async function handleCreateSchool(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: "Could not read form data" }, 400);
  }

  try {
    const schoolName = requireString(form, "school_name", 160);
    const city = requireOneOf(form, "city", CITIES);
    const locality = requireString(form, "locality", 120);
    const coordinatorName = requireString(form, "coordinator_name", 120);
    const coordinatorRole = optionalString(form, "coordinator_role", 80);
    const mobileNumber = requireMobile(form);
    const email = optionalString(form, "email", 160);
    const participationTypes = collectMulti(form, "participation_types", SCHOOL_PARTICIPATION_TYPES);
    const currentRequirementsNote = optionalString(form, "current_requirements_note", 2000);
    const additionalNote = optionalString(form, "additional_note", 2000);
    requireConsent(form);

    if (participationTypes.length === 0) {
      throw new ValidationError("Select at least one way you'd like to participate");
    }

    const referenceNumber = await generateReferenceNumber(env.DB, "school");

    const consentResult = await env.DB.prepare(
      `INSERT INTO consent_records (entity_type, entity_id, consent_text_version) VALUES ('school', 0, ?) RETURNING id;`
    )
      .bind(CONSENT_TEXT_VERSION)
      .first<{ id: number }>();
    const consentId = consentResult?.id ?? null;

    const result = await env.DB.prepare(
      `INSERT INTO school_partners
        (reference_number, school_name, city, locality, coordinator_name, coordinator_role, mobile_number, email,
         current_requirements_note, additional_note, status, consent_record_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)
       RETURNING id;`
    )
      .bind(
        referenceNumber,
        schoolName,
        city,
        locality,
        coordinatorName,
        coordinatorRole,
        mobileNumber,
        email,
        currentRequirementsNote,
        additionalNote,
        consentId
      )
      .first<{ id: number }>();

    const schoolId = result?.id;
    if (!schoolId) {
      throw new Error("Failed to create school partner record");
    }

    if (consentId) {
      await env.DB.prepare(`UPDATE consent_records SET entity_id = ? WHERE id = ?;`).bind(schoolId, consentId).run();
    }

    await Promise.all(
      participationTypes.map((value) =>
        env.DB.prepare(`INSERT INTO school_participation_types (school_partner_id, value) VALUES (?, ?);`).bind(schoolId, value).run()
      )
    );

    await env.DB.prepare(
      `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, note) VALUES ('school', ?, NULL, 'Submitted', 'Created via public form');`
    )
      .bind(schoolId)
      .run();

    await notifyAdminOfSubmission(env, "school", referenceNumber, [
      `${schoolName} · ${city}, ${locality}`,
      `Coordinator: ${coordinatorName} · ${mobileNumber}`,
      participationTypes.join(", "),
    ]);

    return jsonResponse({ ok: true, referenceNumber });
  } catch (err) {
    if (err instanceof ValidationError) {
      return jsonResponse({ ok: false, error: err.message }, 400);
    }
    console.error("school submission failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong on our end. Please try again." }, 500);
  }
}
