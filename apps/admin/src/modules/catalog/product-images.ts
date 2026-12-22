import { supabase } from "@repo/api-client/supabase/client";

const BUCKET = "product-images";
const THUMB_PX = 480;
const MAX_BYTES = 12 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** eBay accepts at most 24 pictures per listing. */
export const MAX_PRODUCT_IMAGES = 24;

/** Why a file can't be uploaded, or null when it can. */
export function imageFileError(file: Pick<File, "name" | "size" | "type">): string | null {
  if (!EXTENSIONS[file.type]) return `${file.name}: use a JPG, PNG or WebP photo.`;
  if (file.size > MAX_BYTES) return `${file.name}: photo is larger than 12 MB.`;
  return null;
}

/** Small WebP copy for product cards, so the page never downloads full photos. */
async function makeThumbnail(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, THUMB_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));
}

/** Upload one photo to the public product-images bucket; returns its URL. */
export async function uploadProductImage(file: File): Promise<string> {
  const problem = imageFileError(file);
  if (problem) throw new Error(problem);
  const id = `catalog/${crypto.randomUUID()}`;
  const path = `${id}.${EXTENSIONS[file.type]}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: "31536000", contentType: file.type });
  if (error) throw new Error(`${file.name}: ${error.message}`);
  // The web app derives this name from the photo's URL (thumbUrl in
  // product-math.ts) and falls back to the full photo when it is missing.
  try {
    const thumb = await makeThumbnail(file);
    if (thumb) {
      await supabase.storage
        .from(BUCKET)
        .upload(`${id}.thumb.webp`, thumb, { cacheControl: "31536000", contentType: thumb.type });
    }
  } catch {
    // The full photo is saved; a missing thumbnail only makes the card slower.
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
