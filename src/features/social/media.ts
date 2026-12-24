const MAX_VIDEO = 20 * 1024 * 1024;
const MAX_EDGE = 1600;

export const isVideoPath = (path: string) => /\.(mp4|webm|mov)$/.test(path);
export const mediaUrl = (path: string) => `/api/files?path=${encodeURIComponent(path)}`;

/** Fotoğrafı küçültüp yeniden yazar; çekildiği yer gibi gizli bilgiler de böylece silinir. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new Error('Bu fotoğraf açılamadı. JPEG ya da PNG dene.'); });
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Fotoğraf hazırlanamadı.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Fotoğraf hazırlanamadı.'))), 'image/jpeg', 0.85));
}

export async function uploadMedia(file: File): Promise<string> {
  const isVideo = file.type.startsWith('video/');
  if (isVideo && file.size > MAX_VIDEO) throw new Error('Video 20 MB sınırını aşıyor. Uzun videolar için YouTube bağlantısı ekle.');
  const form = new FormData();
  if (isVideo) form.set('file', file);
  else form.set('file', await shrink(file), 'foto.jpg');
  const response = await fetch('/api/files', { method: 'POST', body: form, credentials: 'include', headers: { 'X-Ahde-Request': '1' } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.file?.path) throw new Error(result.error || 'Dosya yüklenemedi.');
  return result.file.path;
}
