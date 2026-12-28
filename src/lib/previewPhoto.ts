export async function preparePrivatePhoto(file: File) {
  if (file.size > 12_000_000 || !file.type.startsWith('image/')) throw new Error('Select a photo under 12 MB.');
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 720 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d');
    if (!context || Math.min(canvas.width, canvas.height) < 96) throw new Error('Select a clearer photo.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally { image.close(); }
}
