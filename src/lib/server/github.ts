import 'server-only';

/**
 * Minimal GitHub REST client for the admin "Geliştirme" tab.
 * AHDE_GITHUB_TOKEN must be a fine-grained token limited to this repository
 * (Contents, Issues, Pull requests: read/write). It is read only on the server.
 */
export function githubConfig() {
  const token = process.env.AHDE_GITHUB_TOKEN?.trim();
  const repo = process.env.AHDE_GITHUB_REPO?.trim() || 'arifkaramann-dev/ahdevefaa';
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  return { token, repo };
}

export class GitHubError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function github<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const config = githubConfig();
  if (!config) throw new GitHubError(503, 'GitHub bağlantısı yapılandırılmamış.');
  const response = await fetch(`https://api.github.com/repos/${config.repo}${path}`, {
    method: init.method ?? 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ahde-vefa-app',
      ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  if (!response.ok) throw new GitHubError(response.status, `GitHub isteği başarısız (${response.status}).`);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
