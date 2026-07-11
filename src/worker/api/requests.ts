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
import { notifyAdminOfSubmission } from "../lib/email";
import {
  CITIES,
  CURRENT_CLASSES,
  STREAMS,
  PREPARING_FOR,
  SUBJECTS,
  REQUEST_MATERIAL_TYPES,
  CONSENT_TEXT_VERSION,
} from "../../shared/formOptions";

export async function handleCreateRequest(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: "Could not read form data" }, 400);
  }

  try {
    const studentName = requireString(form, "student_name", 120);
    const mobileNumber = requireMobile(form);
    const city = requireOneOf(form, "city", CITIES);
    const locality = requireString(form, "locality", 120);
    const schoolName = requireString(form, "school_name", 160);
    const currentClass = requireOneOf(form, "current_class", CURRENT_CLASSES);
    const stream = optionalString(form, "stream", 40);
    const streamValue = stream && (STREAMS as readonly string[]).includes(stream) ? stream : null;
    const preparingFor = collectMulti(form, "preparing_for", PREPARING_FOR);
    const subjects = collectMulti(form, "subjects", SUBJECTS);
    const materialTypes = collectMulti(form, "material_types", REQUEST_MATERIAL_TYPES);
    const specificRequirement = optionalString(form, "specific_requirement", 2000);
    const teacherName = optionalString(form, "teacher_name", 120);
    const teacherContact = optionalString(form, "teacher_contact", 20);
    const guardianName = optionalString(form, "guardian_name", 120);
    const guardianContact = optionalString(form, "guardian_contact", 20);
    requireConsent(form);

    if (preparingFor.length === 0) {
      throw new ValidationError("Select at least one exam or examination you're preparing for");
    }

    const referenceNumber = await generateReferenceNumber(env.DB, "request");

    const consentResult = await env.DB.prepare(
      `INSERT INTO consent_records (entity_type, entity_id, consent_text_version) VALUES ('request', 0, ?) RETURNING id;`
    )
      .bind(CONSENT_TEXT_VERSION)
      .first<{ id: number }>();
    const consentId = consentResult?.id ?? null;

    const result = await env.DB.prepare(
      `INSERT INTO resource_requests
        (reference_number, student_name, mobile_number, city, locality, school_name, current_class, stream,
         specific_requirement, teacher_name, teacher_contact, guardian_name, guardian_contact, status, verification_status, consent_record_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 'Unverified', ?)
       RETURNING id;`
    )
      .bind(
        referenceNumber,
        studentName,
        mobileNumber,
        city,
        locality,
        schoolName,
        currentClass,
        streamValue,
        specificRequirement,
        teacherName,
        teacherContact,
        guardianName,
        guardianContact,
        consentId
      )
      .first<{ id: number }>();

    const requestId = result?.id;
    if (!requestId) {
      throw new Error("Failed to create request record");
    }

    if (consentId) {
      await env.DB.prepare(`UPDATE consent_records SET entity_id = ? WHERE id = ?;`).bind(requestId, consentId).run();
    }

    const tagInserts: Promise<unknown>[] = [];
    for (const value of preparingFor) {
      tagInserts.push(env.DB.prepare(`INSERT INTO request_preparing_for (request_id, value) VALUES (?, ?);`).bind(requestId, value).run());
    }
    for (const value of subjects) {
      tagInserts.push(env.DB.prepare(`INSERT INTO request_subjects (request_id, value) VALUES (?, ?);`).bind(requestId, value).run());
    }
    for (const value of materialTypes) {
      tagInserts.push(env.DB.prepare(`INSERT INTO request_material_types (request_id, value) VALUES (?, ?);`).bind(requestId, value).run());
    }
    await Promise.all(tagInserts);

    if (teacherName || teacherContact) {
      await env.DB.prepare(
        `INSERT INTO verification_records (request_id, method, verified_by, verification_status, notes) VALUES (?, 'school_coordinator', ?, 'pending', 'Teacher reference provided at submission');`
      )
        .bind(requestId, teacherName ?? null)
        .run();
    }

    await env.DB.prepare(
      `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, note) VALUES ('request', ?, NULL, 'Submitted', 'Created via public form');`
    )
      .bind(requestId)
      .run();

    await notifyAdminOfSubmission(env, "request", referenceNumber, [
      `${studentName} · ${mobileNumber} · ${city}, ${locality}`,
      `${schoolName} · ${currentClass}${streamValue ? " " + streamValue : ""}`,
      `${preparingFor.join(", ")}${subjects.length ? " — " + subjects.join(", ") : ""}`,
    ]);

    return jsonResponse({ ok: true, referenceNumber });
  } catch (err) {
    if (err instanceof ValidationError) {
      return jsonResponse({ ok: false, error: err.message }, 400);
    }
    console.error("request submission failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong on our end. Please try again." }, 500);
  }
}
