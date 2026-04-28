export const MATERIAL_IMAGES_BUCKET = "material-images";

/**
 * Build a public URL for an object in the material-images bucket.
 * The bucket is public, so this URL is directly browseable.
 */
export function publicImageUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/${MATERIAL_IMAGES_BUCKET}/${storagePath}`;
}

export function imageObjectKey(materialId: string, originalName: string): string {
  const safe = originalName.toLowerCase().replace(/[^a-z0-9.\-_]/g, "_");
  const ts = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  return `${materialId}/${ts}-${rand}-${safe}`;
}
