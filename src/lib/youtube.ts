// YouTube bağlantısından 11 karakterlik video kimliğini çıkarır; tanınmazsa null.
// Desteklenen biçimler: youtube.com/watch?v=, youtu.be/, /shorts/, /live/, /embed/ ve çıplak kimlik.
const ID = /^[A-Za-z0-9_-]{11}$/;

export function youtubeId(input: string): string | null {
  const value = input.trim();
  if (ID.test(value)) return value;
  let url: URL;
  try { url = new URL(value.startsWith('http') ? value : `https://${value}`); } catch { return null; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let candidate: string | null = null;
  if (host === 'youtu.be') candidate = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') candidate = url.searchParams.get('v');
    else {
      const [, kind, id] = url.pathname.split('/');
      if (['shorts', 'live', 'embed', 'v'].includes(kind)) candidate = id ?? null;
    }
  }
  return candidate && ID.test(candidate) ? candidate : null;
}
