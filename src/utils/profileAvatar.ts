import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../lib/firebase';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DIMENSION = 512;

export interface AvatarValidationResult {
  valid: boolean;
  error?: string;
}

/** Verify image file magic bytes so renamed executables or spoofed MIME types are rejected. */
async function hasValidImageSignature(file: File): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (header.length < 12) return false;

  // JPEG: FF D8 FF
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a;
  // WebP: RIFF....WEBP
  const isWebp =
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;

  return isJpeg || isPng || isWebp;
}

export async function validateAvatarFile(file: File): Promise<AvatarValidationResult> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { valid: false, error: 'Please select a JPEG, PNG, or WebP image.' };
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return { valid: false, error: 'Profile picture must be smaller than 2 MB.' };
  }
  const signatureOk = await hasValidImageSignature(file);
  if (!signatureOk) {
    return { valid: false, error: 'The selected file is not a valid image.' };
  }
  return { valid: true };
}

/**
 * Re-encode the uploaded image through Canvas to resize (<= 512px) and strip EXIF/GPS metadata.
 */
async function sanitizeAndCompressAvatar(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.86)
    );
    if (!blob) throw new Error('Could not prepare the profile picture.');
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProfileAvatar(uid: string, file: File): Promise<string> {
  if (!uid) throw new Error('You must be signed in to upload a profile picture.');
  const validation = await validateAvatarFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid profile picture.');
  }

  const sanitizedBlob = await sanitizeAndCompressAvatar(file);
  if (sanitizedBlob.size > MAX_AVATAR_BYTES) {
    throw new Error('Processed profile picture exceeds the 2 MB limit.');
  }

  const safeName = `profile_${Date.now()}.jpg`;
  const storageRef = ref(storage, `users/${uid}/avatar/${safeName}`);
  await uploadBytes(storageRef, sanitizedBlob, {
    contentType: 'image/jpeg',
    cacheControl: 'private, max-age=86400'
  });
  return getDownloadURL(storageRef);
}

export async function deleteProfileAvatarFromStorage(avatarUrl?: string | null): Promise<void> {
  if (!avatarUrl || !avatarUrl.includes('firebasestorage.googleapis.com')) return;
  try {
    const targetRef = ref(storage, avatarUrl);
    await deleteObject(targetRef);
  } catch {
    // Ignore cleanup failures (already deleted or external photo URL).
  }
}

export function isEligibleBloodDonorAge(age?: number | null): boolean {
  if (typeof age !== 'number' || !Number.isFinite(age)) return false;
  return age >= 18 && age <= 65;
}
