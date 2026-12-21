import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';
import { LocalServiceVertical } from '../types/localServices';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export function validateServiceImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    return 'Please choose a JPG, JPEG, PNG, or WebP image.';
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'Image must be 10 MB or smaller.';
  }
  return null;
}

export async function compressServiceImage(file: File, maxWidth = 1280, quality = 0.84): Promise<File> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) return resolve(file);
          const outName = file.name.replace(/\.(png|jpe?g|webp)$/i, '') + '.webp';
          resolve(new File([blob], outName, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadLocalServiceMedia(
  vertical: LocalServiceVertical,
  entityId: string,
  folder: 'cover' | 'gallery' | 'reports' | 'adoptions' | 'lost-found' | 'listings',
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  const err = validateServiceImageFile(file);
  if (err) throw new Error(err);
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prepared = await compressServiceImage(file);
  const storageRef = ref(storage, `${vertical}/${safeId}/${folder}/${Date.now()}_${safeName}`);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, prepared, { contentType: prepared.type });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => reject(error),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (e) {
          reject(e);
        }
      }
    );
  });
}

export function formatTimeAgo(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatINR(amount?: number): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '';
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function isReportStale(iso?: string, maxDays = 14): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts > maxDays * 24 * 60 * 60 * 1000;
}

export function buildWhatsappUrl(phone?: string, message?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  const qs = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${full}${qs}`;
}
