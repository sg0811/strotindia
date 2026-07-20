import type { Env } from "../lib/env";
import { generateReferenceNumber } from "../lib/referenceNumber";
import {
  collectMulti,
  jsonResponse,
  optionalEmail,
  optionalString,
  requireConsent,
  requireMobile,
  requireOneOf,
  requireString,
  ValidationError,
} from "../lib/validate";
import { collectAndUploadPhotos, ImageError } from "../lib/images";
import { notifyAdminOfSubmission } from "../lib/email";
import {
  CITIES,
  CLASSES_EXAMS,
  CONDITIONS,
  CONSENT_TEXT_VERSION,
  OFFER_MATERIAL_TYPES,
  QUANTITY_RANGES,
  SUBJECTS,
} from "../../shared/formOptions";

export async function handleCreateOffer(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: "Could not read form data" }, 400);
  }

  try {
    const giverName = requireString(form, "giver_name", 120);
    const mobileNumber = requireMobile(form);
    const email = optionalEmail(form);
    const city = requireOneOf(form, "city", CITIES);
    const locality = requireString(form, "locality", 120);
    const materialTypes = collectMulti(form, "material_types", OFFER_MATERIAL_TYPES);
    const classesExams = collectMulti(form, "classes_exams", CLASSES_EXAMS);
    const subjects = collectMulti(form, "subjects", SUBJECTS);
    const quantityRange = requireOneOf(form, "quantity_range", QUANTITY_RANGES);
    const condition = requireOneOf(form, "condition", CONDITIONS);
    const description = optionalString(form, "description", 2000);
    requireConsent(form);

    if (materialTypes.length === 0) {
      throw new ValidationError("Select at least one type of material you'd like to offer");
    }

    const referenceNumber = await generateReferenceNumber(env.DB, "offer");

    const consentResult = await env.DB.prepare(
      `INSERT INTO consent_records (entity_type, entity_id, consent_text_version) VALUES ('offer', 0, ?) RETURNING id;`
    )
      .bind(CONSENT_TEXT_VERSION)
      .first<{ id: number }>();
    const consentId = consentResult?.id ?? null;

    const offerResult = await env.DB.prepare(
      `INSERT INTO resource_offers
        (reference_number, giver_name, mobile_number, email, city, locality, quantity_range, condition, description, status, consent_record_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)
       RETURNING id;`
    )
      .bind(referenceNumber, giverName, mobileNumber, email, city, locality, quantityRange, condition, description, consentId)
      .first<{ id: number }>();

    const offerId = offerResult?.id;
    if (!offerId) {
      throw new Error("Failed to create offer record");
    }

    if (consentId) {
      await env.DB.prepare(`UPDATE consent_records SET entity_id = ? WHERE id = ?;`).bind(offerId, consentId).run();
    }

    const tagInserts: Promise<unknown>[] = [];
    for (const value of materialTypes) {
      tagInserts.push(env.DB.prepare(`INSERT INTO offer_material_types (offer_id, value) VALUES (?, ?);`).bind(offerId, value).run());
    }
    for (const value of classesExams) {
      tagInserts.push(env.DB.prepare(`INSERT INTO offer_classes_exams (offer_id, value) VALUES (?, ?);`).bind(offerId, value).run());
    }
    for (const value of subjects) {
      tagInserts.push(env.DB.prepare(`INSERT INTO offer_subjects (offer_id, value) VALUES (?, ?);`).bind(offerId, value).run());
    }
    await Promise.all(tagInserts);

    let uploadedCount = 0;
    try {
      const images = await collectAndUploadPhotos(form, env.RESOURCE_IMAGES, referenceNumber);
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        await env.DB.prepare(
          `INSERT INTO resource_images (offer_id, r2_object_key, mime_type, size_bytes, image_type, moderation_status)
           VALUES (?, ?, ?, ?, ?, 'pending');`
        )
          .bind(offerId, img.key, img.mimeType, img.sizeBytes, i === 0 ? "overview" : "additional")
          .run();
      }
      uploadedCount = images.length;
    } catch (err) {
      if (err instanceof ImageError) {
        return jsonResponse({ ok: false, error: err.message }, 400);
      }
      throw err;
    }

    await env.DB.prepare(
      `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, note) VALUES ('offer', ?, NULL, 'Submitted', 'Created via public form');`
    )
      .bind(offerId)
      .run();

    await notifyAdminOfSubmission(env, "offer", referenceNumber, [
      `${giverName} · ${mobileNumber} · ${city}, ${locality}`,
      `${materialTypes.join(", ")}${classesExams.length ? " — " + classesExams.join(", ") : ""}`,
    ]);

    return jsonResponse({ ok: true, referenceNumber, photosUploaded: uploadedCount });
  } catch (err) {
    if (err instanceof ValidationError) {
      return jsonResponse({ ok: false, error: err.message }, 400);
    }
    console.error("offer submission failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong on our end. Please try again." }, 500);
  }
}
