import type { MetadataRoute } from 'next';

// Beta: arama motorlarına kapalı; bağlantı önizlemeleri (WhatsApp vb.) etkilenmez.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
