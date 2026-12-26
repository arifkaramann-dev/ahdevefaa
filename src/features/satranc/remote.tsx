'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { GOAL, advance, isArrow, linkAt, square } from '@/lib/satranc';
import { Board, SPIN_MS, Wheel, colorOf, wait, type Spin } from './board';

/** Oyunun, bakan kişinin gözünden hâli (private.satranc_view). */
type View = {
  id: string; status: 'invited' | 'active' | 'finished'; invited_by_me: boolean; other_name: string; other_here: boolean;
  mine: number; theirs: number; my_turn: boolean; open: boolean; shown: boolean;
  dice: [number, number] | null; rolled_from: number | null; rolled_by_me: boolean | null; rolls: number; moves: number;
};
type Lobby = { games: View[]; friends: { id: string; name: string }[] };

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function useLobby() {
  const { session } = useWorkspace();
  const ready = Boolean(session.user && session.schemaReady);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!ready) return;
    apiRequest('/api/satranc', 'GET').then((data) => { setLobby({ games: data.games ?? [], friends: data.friends ?? [] }); setError(''); }).catch((e) => setError(message(e, 'Oyunlar yüklenemedi.')));
  }, [ready]);
  useEffect(() => { load(); }, [load]);
  return { ready, lobby, error, load };
}

/** Süren uzak oyunlar ve gelen davetler. Yoksa hiçbir şey göstermez. */
export function RemoteGames() {
  const { lobby } = useLobby();
  if (!lobby?.games.length) return null;
  return <ul className="satranc-games">{lobby.games.map((g) => <li key={g.id}><Link href={`/satranc?oyun=${g.id}`} className="card">
    <strong>{g.other_name}</strong>
    <span>{g.status === 'invited' ? (g.invited_by_me ? 'Cevap bekleniyor' : 'Seni oyuna çağırıyor') : g.my_turn ? 'Sıra sende' : 'Sıra onda'}</span>
  </Link></li>)}</ul>;
}

export function RemoteFriends({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const { notify } = useWorkspace();
  const { ready, lobby, error, load } = useLobby();
  const [busy, setBusy] = useState(false);
  async function invite(id: string) {
    setBusy(true);
    try {
      const { game } = await apiRequest('/api/satranc', 'POST', { action: 'invite', user_id: id });
      router.push(`/satranc?oyun=${game.id}`);
    } catch (e) { notify(message(e, 'Davet gönderilemedi.')); setBusy(false); }
  }
  return <section className="card stack satranc-names">
    <h2>Kiminle oynayacaksın?</h2>
    {!ready ? <Link href="/login" className="button">Giriş yap</Link>
      : error ? <p role="alert">{error} <button type="button" className="button ghost small" onClick={load}>Yeniden dene</button></p>
        : !lobby ? <p className="muted">Arkadaşların geliyor…</p>
          : lobby.friends.length ? lobby.friends.map((f) => <div key={f.id} className="row spread"><span>{f.name}</span><button type="button" className="button small" disabled={busy} onClick={() => void invite(f.id)}>Çağır</button></div>)
            : <p>Önce bir arkadaş ekle. <Link href="/messages?tab=friends" className="text-link">Arkadaşlar</Link></p>}
    <button type="button" className="button ghost" onClick={onCancel}>Vazgeç</button>
  </section>;
}

// ---------------------------------------------------------------------------
export function RemoteRoom({ id, onExit }: { id: string; onExit: () => void }) {
  const { session, loading, notify, confirm } = useWorkspace();
  const ready = Boolean(session.user && session.schemaReady);
  const [view, setView] = useState<View | null>(null);
  const [gone, setGone] = useState(false);
  const [at, setAt] = useState<[number, number]>([5, 5]);
  const [walking, setWalking] = useState<0 | 1 | null>(null);
  const [spin, setSpin] = useState<Spin | null>(null);
  const [sending, setSending] = useState(false);
  const [peek, setPeek] = useState<number | null>(null);
  const current = useRef<View | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /** Sunucudan gelen hâli ekrana taşır; çark yeni döndüyse önce onu ve taşı oynatır. */
  const sync = useCallback(async (next: View | null) => {
    if (!alive.current || busy.current) return;
    if (!next) { setGone(true); return; }
    const now = current.current;
    if (now && next.moves < now.moves) return;
    const rolled = now && next.rolls > now.rolls && next.dice && next.rolled_from !== null;
    current.current = next;
    if (rolled && next.dice && next.rolled_from !== null) {
      busy.current = true;
      const who = next.rolled_by_me ? 0 : 1;
      const from = next.rolled_from;
      const target = advance(from, next.dice[0] + next.dice[1]);
      const place = (n: number) => setAt(who === 0 ? [n, next.theirs] : [next.mine, n]);
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setPeek(null); setWalking(who); place(from);
      await wait(60); // çark ekrana gelsin ki dönüşü görünsün
      setSpin({ value: next.dice[0] + next.dice[1], count: next.rolls });
      await wait(calm ? 600 : SPIN_MS + 350);
      if (!calm) for (let n = from + 1; n < target && alive.current; n++) { place(n); await wait(170); }
      if (!alive.current) return;
      place(target);
      await wait(200);
      setWalking(null);
      busy.current = false;
    }
    setSpin(next.dice && { value: next.dice[0] + next.dice[1], count: next.rolls });
    setAt([next.mine, next.theirs]);
    setView(next);
  }, []);

  const pull = useCallback(async () => {
    if (busy.current || document.visibilityState !== 'visible') return;
    try { await sync((await apiRequest(`/api/satranc?id=${encodeURIComponent(id)}`, 'GET')).game); } catch { /* bağlantı gitti: sıradaki yoklamada yine denenir */ }
  }, [id, sync]);

  const waiting = !view || view.status === 'invited' || !view.my_turn;
  const over = gone || view?.status === 'finished';
  useEffect(() => {
    if (!ready || over) return;
    const start = window.setTimeout(() => void pull(), 0);
    const timer = window.setInterval(() => void pull(), waiting ? 2_500 : 8_000);
    const seen = () => void pull();
    document.addEventListener('visibilitychange', seen);
    return () => { window.clearTimeout(start); window.clearInterval(timer); document.removeEventListener('visibilitychange', seen); };
  }, [ready, over, waiting, pull]);

  async function send(body: Record<string, unknown>) {
    if (sending || busy.current) return;
    setSending(true); setPeek(null);
    try {
      const { game } = await apiRequest('/api/satranc', 'POST', { game_id: id, ...body });
      window.dispatchEvent(new Event('ahde:notifications-changed'));
      if (body.action === 'leave' || (body.action === 'respond' && !body.accept)) { onExit(); return; }
      await sync(game);
    } catch (e) { notify(message(e, 'Hamle yapılamadı.')); void pull(); } finally { if (alive.current) setSending(false); }
  }
  const play = (action: 'roll' | 'show' | 'next') => void send({ action, moves: view?.moves });
  async function leave() {
    if (await confirm({ title: 'Oyunu kapat', message: 'Oyun ikiniz için de kapanır.', confirmLabel: 'Kapat' })) void send({ action: 'leave' });
  }

  if (!loading && !ready) return <section className="card satranc-card satranc-names"><h2>Seni bekleyen bir oyun var</h2><Link href="/login" className="button">Giriş yap</Link></section>;
  if (gone) return <section className="card satranc-card satranc-names"><h2>Bu oyun kapanmış</h2><button type="button" className="button" onClick={onExit}>Oyunlara dön</button></section>;
  if (!view) return <p className="muted">Oyun geliyor…</p>;

  const other = first(view.other_name);
  if (view.status === 'invited') return <section className="card satranc-card satranc-names">
    {view.invited_by_me ? <>
      <h2>{other} bekleniyor</h2><p>Davet gönderildi. Kabul edince oyun burada başlar, çarkı ilk sen çevirirsin.</p>
      <div className="row"><button type="button" className="button secondary" onClick={onExit}>Oyunlara dön</button><button type="button" className="button ghost" disabled={sending} onClick={() => void send({ action: 'leave' })}>Daveti geri çek</button></div>
    </> : <>
      <h2>{view.other_name} seni oyuna çağırıyor</h2>
      <div className="row"><button type="button" className="button" disabled={sending} onClick={() => void send({ action: 'respond', accept: true })}>Oyna</button><button type="button" className="button ghost" disabled={sending} onClick={() => void send({ action: 'respond', accept: false })}>Şimdi değil</button></div>
    </>}
  </section>;

  const turn = walking ?? (view.my_turn ? 0 : 1);
  const spot = turn === 0 ? view.mine : view.theirs;
  const place = square(spot);
  const link = linkAt(spot);
  const looked = peek ? square(peek) : null;
  const finished = view.status === 'finished';
  const why = link && <p className={isArrow(link) ? 'satranc-why is-up' : 'satranc-why is-down'}>{isArrow(link) ? <ArrowUp size={16} /> : <ArrowDown size={16} />}{link.neden}</p>;
  return <div className="satranc-layout">
    <Board players={[{ name: 'Sen', at: at[0] }, { name: other, at: at[1] }]} turn={turn} focus={peek ?? (walking === null && view.open ? spot : undefined)} onPick={walking !== null ? undefined : (n) => setPeek(peek === n ? null : n)} />
    <div className="stack">
      <ul className="satranc-players">{['Sen', view.other_name].map((name, i) => <li key={i} className={i === turn && !finished ? 'is-turn' : ''}><i className="satranc-dot" style={{ background: colorOf(i) }} aria-hidden="true" />{name}<small>{at[i] === GOAL ? 'vardı' : i === 1 && view.other_here ? 'burada' : ''}</small></li>)}</ul>
      <section className="card satranc-card" aria-live="polite">
        {looked ? <>
          <small className="eyebrow">{looked.n}. kare</small><h2>{looked.ad}</h2><p><strong>{looked.sade}.</strong> {looked.anlam}</p>
          <button type="button" className="button secondary" onClick={() => setPeek(null)}>Oyuna dön</button>
        </> : finished && walking === null ? <>
          <small className="eyebrow">Yolun sonu</small><h2>İkiniz de vardınız</h2><p>{other} ile en çok hangi karede durdunuz?</p>
          <button type="button" className="button" onClick={onExit}>Oyunlara dön</button>
        </> : view.open && walking === null ? <>
          <small className="eyebrow">{turn === 1 && `${other} · `}{spin && `${spin.value} geldi · `}{spot === GOAL ? 'yolun sonu' : `${spot}. kare`}</small>
          <h2>{place.ad}</h2>
          {!view.shown ? (turn === 0
            ? <><p>Sence ne demek?</p><button type="button" className="button secondary" disabled={sending} onClick={() => play('show')}>Anlamını aç</button></>
            : <p>{other} anlamını düşünüyor.</p>)
            : <>
              <p><strong>{place.sade}.</strong> {place.anlam}</p>
              {why || <p className="satranc-ask">{place.soru}</p>}
              {turn === 0 && <button type="button" className={`button${link && !isArrow(link) ? ' secondary' : ''}`} disabled={sending} onClick={() => play('next')}>{link ? `${square(link.to).ad} karesine ${isArrow(link) ? 'çık' : 'in'}` : 'Devam'}</button>}
            </>}
        </> : <div className="satranc-turn">
          <Wheel spin={spin} onSpin={turn === 0 && walking === null && !sending ? () => play('roll') : undefined} />
          <div>
            {walking === null && <small className="eyebrow">{spot}. kare · {place.ad}</small>}
            <h2>{turn === 0 ? 'Sıra sende' : `Sıra: ${other}`}</h2>
            {turn === 0
              ? <button type="button" className="button satranc-roll" disabled={sending || walking !== null} onClick={() => play('roll')}>Çarkı çevir</button>
              : <p className="muted">{walking !== null ? 'Çark dönüyor.' : view.other_here ? 'Çevirmesini bekliyoruz.' : 'Bekleme; oynayınca sana haber gelir.'}</p>}
          </div>
        </div>}
      </section>
      {!finished && <button type="button" className="button ghost small" disabled={sending} onClick={() => void leave()}><X size={14} />Oyunu kapat</button>}
    </div>
  </div>;
}
