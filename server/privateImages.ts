import { randomUUID } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { Jimp } from 'jimp';
import production from '../firebase-applet-config.json';
import { adminServices } from './firebaseAdmin';
import { CommerceError } from './commerceAccess';

export async function savePrivateImage(folder: 'partnerPhotos' | 'previewWorkerPhotos', uid: string, input: unknown) {
  if (!/^[\w-]{1,128}$/.test(uid) || typeof input !== 'string' || input.length > 1_400_000 ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(input)) {
    throw new CommerceError(400, 'Select a JPEG photo up to 1 MB.');
  }
  const bytes = Buffer.from(input.slice('data:image/jpeg;base64,'.length), 'base64');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 1_000_000) throw new CommerceError(400, 'Select a valid JPEG photo.');
  let image;
  try {
    image = await Jimp.read(bytes);
    if (image.width < 96 || image.height < 96 || image.width * image.height > 12_000_000) throw new Error();
    image.scaleToFit({ w: 720, h: 720 });
  } catch { throw new CommerceError(400, 'The photo could not be processed. Select another JPEG.'); }
  const { app } = adminServices();
  const bucket = process.env.FIREBASE_STORAGE_BUCKET ||
    (app.options.projectId === production.projectId ? production.storageBucket : '');
  if (!bucket) throw new CommerceError(503, 'Private photo storage is not configured.');
  const ref = `${folder}/${uid}/${randomUUID()}.jpg`;
  await getStorage(app).bucket(bucket).file(ref).save(await image.getBuffer('image/jpeg', { quality: 82 }), {
    resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'private, no-store', metadata: { owner: uid } },
  });
  return ref;
}
