import type { Env } from "./env";

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB
const MAX_FILES = 5;

export class ImageError extends Error {}

function sniffMimeType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function extForMime(mime: string): string {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "bin";
}

export interface UploadedImage {
  key: string;
  mimeType: string;
  sizeBytes: number;
}

export async function collectAndUploadPhotos(
  form: FormData,
  bucket: Env["RESOURCE_IMAGES"],
  referenceNumber: string,
  field = "photos"
): Promise<UploadedImage[]> {
  const files = form
    .getAll(field)
    .filter((v): v is File => v instanceof File && v.size > 0)
    .slice(0, MAX_FILES);

  const uploaded: UploadedImage[] = [];

  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      throw new ImageError(`Each photo must be under 8MB (${file.name} is too large)`);
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer.slice(0, 16));
    const sniffed = sniffMimeType(bytes);
    if (!sniffed) {
      throw new ImageError(`${file.name} isn't a recognised JPG, PNG, or WEBP image`);
    }
    const key = `offers/${referenceNumber}/${crypto.randomUUID()}.${extForMime(sniffed)}`;
    await bucket.put(key, buffer, { httpMetadata: { contentType: sniffed } });
    uploaded.push({ key, mimeType: sniffed, sizeBytes: file.size });
  }

  return uploaded;
}
