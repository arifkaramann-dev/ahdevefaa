import 'server-only';
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from '@/lib/supabase/config';

type Delivery = { endpoint: string; p256dh: string; auth: string; title: string; body: string; link: string; tag: string; id: string };

function env(name: string) {
  return process.env[name]?.trim() || '';
}

export function pushPublicKey(): string {
  return env('VAPID_PUBLIC_KEY');
}

export function pushConfigured(): boolean {
  return Boolean(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY') && env('PUSH_DISPATCH_SECRET').length >= 32);
}

let running: Promise<number> | null = null;
let lastRun = 0;

/**
 * Sends pending notifications as phone pushes. Safe to call often: concurrent
 * calls share one run, and calls within `minIntervalMs` of the last run are skipped.
 * Never throws.
 */
export function dispatchPush(minIntervalMs = 0): Promise<number> {
  if (!pushConfigured()) return Promise.resolve(0);
  if (running) return running;
  if (minIntervalMs && Date.now() - lastRun < minIntervalMs) return Promise.resolve(0);
  lastRun = Date.now();
  running = run().catch(() => 0).finally(() => { running = null; });
  return running;
}

async function run(): Promise<number> {
  const { config } = getSupabaseConfig();
  if (!config) return 0;
  const secret = env('PUSH_DISPATCH_SECRET');
  // Publishable key only, no member session: the dispatch secret is checked in the database.
  const client = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.rpc('push_run', { _secret: secret });
  if (error || !Array.isArray(data)) return 0;
  const deliveries = data as Delivery[];
  if (!deliveries.length) return 0;
  webpush.setVapidDetails(env('VAPID_SUBJECT') || 'https://ahdevefaa.onrender.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  let sent = 0;
  await Promise.all(deliveries.map(async (item) => {
    const payload = JSON.stringify({ title: item.title, body: item.body, link: item.link || '/notifications', tag: `${item.tag}-${item.id}` });
    try {
      await webpush.sendNotification({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } }, payload, { TTL: 60 * 60 * 12, urgency: 'normal' });
      sent += 1;
    } catch (cause) {
      const status = (cause as { statusCode?: number }).statusCode;
      const body = String((cause as { body?: unknown }).body ?? '').slice(0, 200);
      // Host and status only: the endpoint itself is a capability URL.
      console.warn(`[push] delivery failed host=${new URL(item.endpoint).host} status=${status ?? 'network'} ${body}`);
      if (status === 404 || status === 410) await client.rpc('push_remove_endpoint', { _secret: secret, _endpoint: item.endpoint });
    }
  }));
  return sent;
}
