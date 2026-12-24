import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, requireMutationHeader } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const BUCKET = 'platform-media';
const MAX_SIZE = 20 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'application/pdf': 'pdf',
  'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/mp4': 'm4a',
  'video/webm': 'webm', 'video/mp4': 'mp4', 'video/quicktime': 'mov',
};

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.slice(start, end));
}

/** Checks magic bytes so a renamed file cannot pretend to be another type. */
function matchesType(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value);
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/gif') return ascii(bytes, 0, 3) === 'GIF';
  if (mime === 'image/webp') return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP';
  if (mime === 'application/pdf') return ascii(bytes, 0, 4) === '%PDF';
  if (mime === 'audio/webm' || mime === 'video/webm') return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (mime === 'audio/ogg') return ascii(bytes, 0, 4) === 'OggS';
  if (mime === 'audio/wav') return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE';
  if (mime === 'audio/mpeg') return ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (mime === 'audio/mp4' || mime === 'video/mp4' || mime === 'video/quicktime') return ascii(bytes, 4, 8) === 'ftyp';
  return false;
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'platform-file-upload', 10, 60_000);
  if (limited) return limited;
  const csrf = requireMutationHeader(request);
  if (csrf) return csrf;
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > MAX_SIZE + 65_536) return apiError('Dosya boyutu 20 MB sınırını aşıyor.', 413);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') return apiError('Dosya gerekli.', 400);
  // Browsers report recorder output as e.g. "audio/webm;codecs=opus".
  const mime = file.type.split(';', 1)[0].trim().toLowerCase();
  const extension = EXTENSIONS[mime];
  if (file.size < 1 || file.size > MAX_SIZE || !extension) return apiError('Dosya türü veya boyutu desteklenmiyor (PDF, görsel, ses veya video; en fazla 20 MB).', 415);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesType(bytes, mime)) return apiError('Dosya içeriği türüyle eşleşmiyor.', 415);
  const path = `${user.id}/${randomUUID()}.${extension}`;
  const upload = await client.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false, cacheControl: '60' });
  if (upload.error) return apiError('Dosya depolanamadı.', 503);
  const record = await client.from('media_files').insert({ owner_id: user.id, path, mime_type: mime, size_bytes: file.size }).select('id,path,mime_type,size_bytes').single();
  if (record.error) {
    await client.storage.from(BUCKET).remove([path]);
    return apiError('Dosya kaydı oluşturulamadı.', 503);
  }
  return json({ file: record.data }, 201);
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'platform-file-read', 300, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const path = request.nextUrl.searchParams.get('path') ?? '';
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(path)) return apiError('Dosya yolu geçersiz.', 400);
  // RLS lets the owner, conversation members and public post readers see the row.
  const record = await client.from('media_files').select('path').eq('path', path).maybeSingle();
  if (record.error || !record.data) return apiError('Dosya bulunamadı.', 404);
  const signed = await client.storage.from(BUCKET).createSignedUrl(path, /\.(mp4|webm|mov)$/.test(path) ? 3600 : 60);
  if (signed.error || !signed.data?.signedUrl) return apiError('Dosya bağlantısı üretilemedi.', 503);
  const { config } = getSupabaseConfig();
  if (!config || new URL(signed.data.signedUrl).origin !== new URL(config.url).origin) return apiError('Dosya bağlantısı doğrulanamadı.', 503);
  return new Response(null, { status: 302, headers: { Location: signed.data.signedUrl, 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' } });
}
