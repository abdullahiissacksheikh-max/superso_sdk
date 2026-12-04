/**
 * Cloudinary-specific reference data for the Storage module. All actual
 * Cloudinary API interaction (the unsigned/signed upload request, resource
 * type resolution, credential loading) happens server-side — see
 * docs/storage.md "Cloudinary Provider Configuration" — the SDK never talks
 * to Cloudinary directly and never sees a Cloud Name, Upload Preset, API
 * Key, or API Secret. This file exists only to expose the documented
 * MIME-type → `resource_type` mapping as a typed constant, so consumer
 * applications that want to predict how a given file will be categorized
 * (e.g. to pick a bucket, or to preemptively warn a user) don't have to
 * hardcode the table themselves.
 */

/** Cloudinary's four resource type buckets, exactly as docs/storage.md documents them. */
export type CloudinaryResourceType = 'image' | 'video' | 'raw';

/**
 * The MIME-type-prefix → `resource_type` resolution rule the backend applies
 * to every upload (docs/storage.md "Cloudinary Provider Configuration" —
 * "Supported content types"): `image/*` → `image`, `video/*` → `video`,
 * `audio/*` → `video` (Cloudinary's audio convention), everything else
 * (PDF, ZIP, DOCX, and any other binary) → `raw`.
 */
export function resolveCloudinaryResourceType(mimeType: string): CloudinaryResourceType {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'video';
  return 'raw';
}
