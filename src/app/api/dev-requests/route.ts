import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { github, githubConfig, GitHubError } from '@/lib/server/github';

export const dynamic = 'force-dynamic';

const LABEL = 'gelistirme';
type Issue = { number: number; title: string; body: string | null; state: 'open' | 'closed'; labels: Array<{ name: string }>; created_at: string; updated_at: string; html_url: string; comments: number; pull_request?: unknown };
type Comment = { body: string; created_at: string; user: { login: string; type: string } };
type Pull = { number: number; html_url: string; head: { ref: string }; mergeable_state?: string };

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), title: z.string().trim().min(4).max(120), body: z.string().trim().min(10).max(6000) }).strict(),
  z.object({ action: z.literal('comment'), number: z.number().int().positive(), body: z.string().trim().min(2).max(4000) }).strict(),
  z.object({ action: z.literal('approve'), number: z.number().int().positive() }).strict(),
  z.object({ action: z.literal('cancel'), number: z.number().int().positive() }).strict(),
]);

async function adminOnly() {
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user || (await databaseRole(client, user.id)) !== 'admin') return apiError('Yönetici yetkisi gerekiyor.', 403);
  return null;
}

function statusOf(issue: Issue) {
  const labels = issue.labels.map((label) => label.name);
  if (labels.includes('yayinda')) return 'published';
  if (labels.includes('onay-bekliyor')) return 'awaiting_approval';
  if (labels.includes('hata')) return 'failed';
  if (labels.includes('calisiyor')) return 'working';
  return issue.state === 'closed' ? 'closed' : 'queued';
}

async function pullFor(number: number) {
  const pulls = await github<Pull[]>(`/pulls?state=open&per_page=50`);
  return pulls.find((pull) => pull.head.ref.startsWith(`claude/issue-${number}-`)) ?? null;
}

// Strip the issue template so the admin sees what they wrote.
function requestText(body: string | null) {
  return (body ?? '').split('\n---\n')[0].trim();
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'dev-requests-read', 30, 60_000);
  if (limited) return limited;
  const denied = await adminOnly();
  if (denied) return denied;
  if (!githubConfig()) return json({ configured: false, requests: [] });
  try {
    const issues = (await github<Issue[]>(`/issues?labels=${LABEL}&state=all&per_page=20&sort=created&direction=desc`)).filter((issue) => !issue.pull_request);
    const requests = await Promise.all(issues.map(async (issue, index) => {
      const status = statusOf(issue);
      // Only fetch details for the most recent requests to stay well within rate limits.
      const comments = index < 8 && issue.comments > 0 ? await github<Comment[]>(`/issues/${issue.number}/comments?per_page=100`) : [];
      const pull = status === 'awaiting_approval' ? await pullFor(issue.number) : null;
      return {
        number: issue.number,
        title: issue.title,
        body: requestText(issue.body),
        status,
        created_at: issue.created_at,
        updated_at: issue.updated_at,
        url: issue.html_url,
        pull: pull ? { number: pull.number, url: pull.html_url } : null,
        comments: comments.slice(-6).map((comment) => ({ body: comment.body.slice(0, 4000), created_at: comment.created_at, fromAdmin: comment.body.startsWith('@claude ') })),
      };
    }));
    return json({ configured: true, requests });
  } catch (error) {
    return apiError(error instanceof GitHubError ? error.message : 'Geliştirme istekleri yüklenemedi.', 502);
  }
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'dev-requests', 10, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 16_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('İstek alanları geçersiz. Başlık en az 4, açıklama en az 10 karakter olmalı.', 400);
  const denied = await adminOnly();
  if (denied) return denied;
  if (!githubConfig()) return apiError('GitHub bağlantısı yapılandırılmamış.', 503);
  const input = parsed.data;
  try {
    switch (input.action) {
      case 'create': {
        const issue = await github<Issue>('/issues', {
          method: 'POST',
          body: {
            title: input.title,
            body: `${input.body}\n\n---\n_Bu istek Ahde Vefa yönetim panelinden gönderildi. @claude: CLAUDE.md kurallarına uyarak bu isteği uygula ve sonunda kullanıcıya yönelik kısa bir Türkçe özet yaz._`,
          },
        });
        // Adding the label separately guarantees a single `labeled` event, which starts the workflow.
        await github(`/issues/${issue.number}/labels`, { method: 'POST', body: { labels: [LABEL] } });
        return json({ number: issue.number }, 201);
      }
      case 'comment': {
        await github(`/issues/${input.number}/comments`, { method: 'POST', body: { body: `@claude ${input.body}` } });
        return json({ ok: true });
      }
      case 'approve': {
        const pull = await pullFor(input.number);
        if (!pull) return apiError('Onay bekleyen bir değişiklik bulunamadı.', 404);
        await github(`/pulls/${pull.number}/merge`, { method: 'PUT', body: { merge_method: 'squash', commit_title: `Geliştirme isteği #${input.number} (#${pull.number})` } });
        await github(`/issues/${input.number}/labels/onay-bekliyor`, { method: 'DELETE' }).catch(() => undefined);
        await github(`/issues/${input.number}/labels`, { method: 'POST', body: { labels: ['yayinda'] } });
        await github(`/issues/${input.number}/comments`, { method: 'POST', body: { body: '✅ Yönetici onayladı; değişiklik ve veritabanı migration\'ı yayına alınıyor.' } });
        return json({ ok: true });
      }
      case 'cancel': {
        const pull = await pullFor(input.number);
        if (pull) await github(`/pulls/${pull.number}`, { method: 'PATCH', body: { state: 'closed' } });
        await github(`/issues/${input.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
        return json({ ok: true });
      }
    }
  } catch (error) {
    if (error instanceof GitHubError && error.status === 405) return apiError('Değişiklik şu anda birleştirilemiyor (çakışma veya bekleyen kontroller). Biraz sonra tekrar deneyin.', 409);
    return apiError(error instanceof GitHubError ? error.message : 'GitHub işlemi tamamlanamadı.', 502);
  }
}
