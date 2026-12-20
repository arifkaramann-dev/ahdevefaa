import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { github, githubConfig, GitHubError } from '@/lib/server/github';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

type Commit = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } | null } };

async function adminOnly() {
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user || (await databaseRole(client, user.id)) !== 'admin') return apiError('Yönetici yetkisi gerekiyor.', 403);
  return null;
}

function deployHook(): string | null {
  const value = process.env.RENDER_DEPLOY_HOOK_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'api.render.com' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Render sets RENDER_GIT_COMMIT on every deploy: it tells which commit is live. */
function liveCommit(): string | null {
  const value = process.env.RENDER_GIT_COMMIT?.trim();
  return value && /^[0-9a-f]{7,40}$/i.test(value) ? value.toLowerCase() : null;
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'deploys-read', 30, 60_000);
  if (limited) return limited;
  const denied = await adminOnly();
  if (denied) return denied;
  const live = liveCommit();
  const base = { live, hookConfigured: Boolean(deployHook()), githubConfigured: Boolean(githubConfig()) };
  if (!githubConfig()) return json({ ...base, commits: [] });
  try {
    const commits = await github<Commit[]>('/commits?sha=main&per_page=25');
    const liveIndex = live ? commits.findIndex((commit) => commit.sha.startsWith(live)) : -1;
    return json({
      ...base,
      commits: commits.map((commit, index) => ({
        sha: commit.sha,
        url: commit.html_url,
        title: commit.commit.message.split('\n')[0].slice(0, 200),
        author: commit.commit.author?.name ?? '',
        date: commit.commit.author?.date ?? null,
        // Commits above the live one are on GitHub but not yet on Render.
        state: liveIndex === -1 ? 'unknown' : index < liveIndex ? 'pending' : index === liveIndex ? 'live' : 'past',
      })),
    });
  } catch (error) {
    return apiError(error instanceof GitHubError ? error.message : 'Geliştirme geçmişi yüklenemedi.', 502);
  }
}

const schema = z.object({ action: z.literal('deploy') }).strict();

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'deploys', 3, 10 * 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 1024);
  if (!body.ok) return body.response;
  if (!schema.safeParse(body.body).success) return apiError('Yayın isteği geçersiz.', 400);
  const denied = await adminOnly();
  if (denied) return denied;
  const hook = deployHook();
  if (!hook) return apiError('Render yayın bağlantısı (RENDER_DEPLOY_HOOK_URL) tanımlanmamış.', 503);
  try {
    const response = await fetch(hook, { method: 'POST', cache: 'no-store' });
    if (!response.ok) return apiError(`Render yayını başlatamadı (${response.status}).`, 502);
    return json({ ok: true });
  } catch {
    return apiError('Render’a ulaşılamadı. Biraz sonra tekrar deneyin.', 502);
  }
}
