import { describe, expect, it } from 'vitest';
import { youtubeId } from '@/lib/youtube';

describe('youtubeId', () => {
  it('reads the common link shapes', () => {
    for (const link of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ']) {
      expect(youtubeId(link)).toBe('dQw4w9WgXcQ');
    }
  });
  it('finds the link inside brackets or a sentence', () => {
    for (const link of ['[https://youtu.be/dQw4w9WgXcQ]', '<https://youtu.be/dQw4w9WgXcQ?si=abc>', '[izle](https://youtube.com/shorts/dQw4w9WgXcQ)', 'Bugünün videosu: https://youtu.be/dQw4w9WgXcQ hayırlı sabahlar']) {
      expect(youtubeId(link)).toBe('dQw4w9WgXcQ');
    }
  });
  it('refuses other sites and broken ids', () => {
    for (const link of ['https://evil.example/?u=https://youtu.be/dQw4w9WgXcQ', '[youtube]', 'https://vimeo.com/123', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com/watch?v=short', 'javascript:alert(1)', '']) {
      expect(youtubeId(link)).toBeNull();
    }
  });
});
