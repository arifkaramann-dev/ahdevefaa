'use client';

import './satranc.css';
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RotateCcw, Smartphone, UserRound, UsersRound, X } from 'lucide-react';
import { MakamHeader } from '@/components/makam';
import { useWorkspace } from '@/components/providers';
import { KLASIK, TAHTALAR, isArrow, tahtaBul, yolBul, type Tahta } from '@/lib/satranc';
import { PRINCIPLES, principleBySlug } from '@/lib/principles';
import { Board, wait } from './board';
import { Dinle, Kitap, Neden, Sahne, useGorunur } from './kitap';
import { Bulusma, MUHURLER, Muhur, type Player } from './muhur';
import { RemoteFriends, RemoteGames, RemoteRoom } from './remote';
import { SPIN_MS, Wheel, draw, type Spin } from './wheel';

/** acik: taş kareye varmış ama kart henüz kapatılmamış (yenileyince yılandan kaçılmasın). */
type Game = { tahta?: string; players: Player[]; turn: number; acik?: boolean };
/** rol: çark bekleniyor · cark: dönüyor · yuruyor: taş ilerliyor · kart: kare okunuyor */
type Phase = 'rol' | 'cark' | 'yuruyor' | 'kart';

const SAVE = 'ahde-satranc';
const SEEN = 'ahde-satranc-tur';

function load(): Game | null {
  try {
    const game = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Game | null;
    const goal = game ? tahtaBul(game.tahta)?.goal : undefined;
    const ok = game && goal && Array.isArray(game.players) && game.players.length > 0
      && game.players.every((p) => typeof p.name === 'string' && Number.isInteger(p.at) && p.at >= 1 && p.at <= goal)
      && Number.isInteger(game.turn) && game.turn >= 0 && game.turn < game.players.length;
    return ok ? game : null;
  } catch { return null; }
}
/** Sesli okuma için: parçaların arasında durulsun. */
const soz = (...parts: (string | undefined)[]) => parts.filter((p): p is string => Boolean(p)).map((p) => (/[.?!…”]$/.test(p) ? p : `${p}.`)).join(' ');
const store = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* gizli pencere: kayıt tutulmaz */ }
};

// ---------------------------------------------------------------------------
// İlk kez gelen için: kuralları okutmadan, tahtanın üstünde dört adımda gösterir.
function dersler(t: Tahta): { at: number; to?: number; title: string; text: string }[] {
  const klasik = t === KLASIK;
  const ok = klasik ? yolBul(t, 24)! : t.arrows[0]; const yilan = klasik ? yolBul(t, 47)! : t.snakes[0];
  return [
    { at: t.goal, title: 'Buraya varacaksın', text: klasik ? 'En üstteki kare Visâl, yani kavuşma. Oyun orada biter.' : `En üstteki kare ${t.squares[t.goal - 1].ad}. Oyun orada biter.` },
    { at: t.start, to: t.start + (klasik ? 7 : 4), title: 'Çarkı çevir, yürü', text: t.cocuk ? 'Gelen sayı kadar ilerlersin. Her karede küçük bir söz çıkar.' : 'Gelen sayı kadar ilerlersin. Her karede bir hâl yazar.' },
    { at: ok.from, to: ok.to, title: 'Ok yukarı çıkarır', text: 'Okun başladığı kareye gelirsen ucuna çıkarsın.' },
    { at: yilan.from, to: yilan.to, title: 'Yılan aşağı indirir', text: 'Yılanın başına gelirsen kuyruğuna inersin. Düşmek oyunun parçası; çark yine döner.' },
  ];
}

function Lesson({ tahta, onDone }: { tahta: Tahta; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState(false);
  const [spin, setSpin] = useState<Spin | null>(null);
  const steps = dersler(tahta);
  const current = steps[step];
  const { at, to } = current;
  useEffect(() => {
    if (!to) return;
    const cark = step === 1 ? window.setTimeout(() => setSpin({ value: to - at, count: 1 }), 500) : 0;
    const timer = window.setTimeout(() => setMoved(true), step === 1 ? 500 + SPIN_MS + 300 : 1100);
    return () => { window.clearTimeout(cark); window.clearTimeout(timer); };
  }, [step, at, to]);
  const last = step === steps.length - 1;
  return <Kitap sol={<Board tahta={tahta} players={step === 0 ? [] : [{ name: '', at: moved && to ? to : at }]} turn={0} focus={at} />}>
    <div className={`satranc-el${step === 1 ? '' : ' is-kart'}`}>
      <Wheel slices={tahta.slices} cocuk={tahta.cocuk} spin={spin} />
      <section className="satranc-yazi" aria-live="polite"><div key={step} className="satranc-acilis">
        <small className="eyebrow">Nasıl oynanır · {step + 1}/{steps.length}</small>
        <h2>{current.title}</h2>
        <p>{current.text}</p>
        <div className="row">
          <button type="button" className="button" onClick={() => { if (last) onDone(); else { setMoved(false); setStep(step + 1); } }}>{last ? 'Oyuna geç' : 'Devam'}</button>
          {!last && <button type="button" className="button ghost" onClick={onDone}>Geç</button>}
        </div>
      </div></section>
    </div>
  </Kitap>;
}

// ---------------------------------------------------------------------------
function Choose({ tahta, onPick }: { tahta: Tahta; onPick: (tahta: Tahta) => void }) {
  const pick = (cocuk: boolean, ilke?: string) => { const next = TAHTALAR.find((t) => t.cocuk === cocuk && t.ilke === ilke); if (next) onPick(next); };
  return <div className="satranc-choose">
    <div className="chip-row" role="group" aria-label="Kimler için">
      <button type="button" className="chip" aria-pressed={!tahta.cocuk} onClick={() => pick(false, tahta.ilke)}>Yetişkin</button>
      <button type="button" className="chip" aria-pressed={tahta.cocuk} onClick={() => pick(true, tahta.ilke)}>Çocuk</button>
    </div>
    <div className="chip-row" role="group" aria-label="Konu">
      <button type="button" className="chip" aria-pressed={!tahta.ilke} onClick={() => pick(tahta.cocuk)}>{tahta.cocuk ? 'Kavuşma yolu' : 'Büyük oyun'}</button>
      {PRINCIPLES.map((p) => <button key={p.slug} type="button" className="chip" aria-pressed={tahta.ilke === p.slug} onClick={() => pick(tahta.cocuk, p.slug)}>{p.name}</button>)}
    </div>
  </div>;
}

function Setup({ tahta, onPick, onStart }: { tahta: Tahta; onPick: (tahta: Tahta) => void; onStart: (players: Omit<Player, 'at'>[]) => void }) {
  const [mode, setMode] = useState<'sec' | 'beraber' | 'uzaktan'>('sec');
  const [names, setNames] = useState<{ name: string; muhur?: number }[]>([{ name: '', muhur: 0 }, { name: '', muhur: 1 }]);
  const bos = (used: { muhur?: number }[]) => MUHURLER.map((_, i) => i).filter((i) => !used.some((n) => n.muhur === i));
  const degis = (i: number, part: { name?: string; muhur?: number }) => setNames(names.map((n, j) => (j === i ? { ...n, ...part } : n)));
  function submit(event: FormEvent) {
    event.preventDefault();
    onStart(names.map((n, i) => ({ ...n, name: n.name.trim() || `${i + 1}. oyuncu` })));
  }
  return <Kitap sakin sol={<Board tahta={tahta} players={[]} turn={0} />}>
    {mode === 'sec' && <Wheel slices={tahta.slices} cocuk={tahta.cocuk} spin={null} />}
    {mode === 'uzaktan' ? <RemoteFriends onCancel={() => setMode('sec')} />
      : mode === 'sec' ? <div className="satranc-kur"><RemoteGames /><Choose tahta={tahta} onPick={onPick} /><div className="satranc-setup">
        <button type="button" className="satranc-mode" onClick={() => onStart([{ name: 'Sen' }])}><UserRound size={24} strokeWidth={1.5} /><strong>Tek başına</strong><span>Kendi hızında, düşünerek.</span></button>
        <button type="button" className="satranc-mode" onClick={() => setMode('beraber')}><UsersRound size={24} strokeWidth={1.5} /><strong>Beraber</strong><span>Kaç kişi olursanız olun, aynı ekranda sırayla.</span></button>
        {tahta === KLASIK && <button type="button" className="satranc-mode" onClick={() => setMode('uzaktan')}><Smartphone size={24} strokeWidth={1.5} /><strong>Uzaktan</strong><span>Bir arkadaşınla, herkes kendi telefonunda.</span></button>}
      </div></div>
        : <form className="satranc-kur satranc-names" onSubmit={submit}>
          <h2>Kimler oynuyor? <small className="muted">{names.length} kişi</small></h2>
          {names.map((n, i) => { const sira = bos(names); const next = sira.find((m) => m > (n.muhur ?? -1)) ?? sira[0]; return <div key={i} className="satranc-name">
            <button type="button" className="satranc-muhur-sec" disabled={next === undefined || n.muhur === undefined} onClick={() => degis(i, { muhur: next })} aria-label={`${i + 1}. oyuncunun mührü: ${MUHURLER[n.muhur ?? -1]?.ad ?? 'adının baş harfi'}. Değiştir`}><Muhur player={{ name: n.name || `${i + 1}`, at: 1, muhur: n.muhur }} i={i} /></button>
            <input className="app-input" value={n.name} maxLength={20} placeholder={`${i + 1}. oyuncu`} aria-label={`${i + 1}. oyuncunun adı`} autoFocus={i > 1 && i === names.length - 1} onChange={(e) => degis(i, { name: e.target.value })} />
            {names.length > 2 && <button type="button" className="icon-button" aria-label={`${i + 1}. oyuncuyu çıkar`} onClick={() => setNames(names.filter((_, j) => j !== i))}><X size={18} /></button>}
          </div>; })}
          <button type="button" className="button ghost small" onClick={() => setNames([...names, { name: '', muhur: bos(names)[0] }])}>Oyuncu ekle</button>
          <div className="row"><button className="button">Başla</button><button type="button" className="button ghost" onClick={() => setMode('sec')}>Vazgeç</button></div>
        </form>}
  </Kitap>;
}

// ---------------------------------------------------------------------------
function Play({ initial, onReset, onYol }: { initial: Game; onReset: () => void; onYol: (yol: number) => void }) {
  const { confirm } = useWorkspace();
  const tahta = tahtaBul(initial.tahta) ?? KLASIK;
  const { goal, start } = tahta;
  const square = (n: number) => tahta.squares[n - 1];
  const linkAt = (n: number) => yolBul(tahta, n);
  const sade = (s: { sade?: string }) => s.sade && <strong>{s.sade}. </strong>;
  const [game, setGame] = useState(initial);
  const [phase, setPhase] = useState<Phase>(initial.acik ? 'kart' : 'rol');
  const [spin, setSpin] = useState<Spin | null>(null);
  const [shown, setShown] = useState(initial.players.length === 1 || tahta !== KLASIK);
  const [peek, setPeek] = useState<number | null>(null);
  const alive = useRef(true);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = list.current; const item = row?.children[game.turn] as HTMLElement | undefined;
    if (row && item) row.scrollLeft = item.offsetLeft - row.clientWidth / 2 + item.clientWidth / 2;
  }, [game.turn]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const group = game.players.length > 1;
  const player = game.players[game.turn];
  const finished = game.players.every((p) => p.at === goal);
  const place = square(player.at);
  const link = linkAt(player.at);
  const yol = (player.at - start) / (goal - start);
  useEffect(() => { onYol(yol); }, [yol, onYol]);

  // Yalnız durulan hâl kaydedilir; yürürken sayfa kapanırsa çark çevrilmemiş sayılır.
  const oynuyor = phase === 'cark' || phase === 'yuruyor';
  useEffect(() => { if (!oynuyor) store(SAVE, finished ? null : JSON.stringify({ ...game, acik: phase === 'kart' })); }, [game, phase, oynuyor, finished]);

  const put = useCallback((at: number) => setGame((g) => ({ ...g, players: g.players.map((p, i) => (i === g.turn ? { ...p, at } : p)) })), []);

  async function roll() {
    if (phase !== 'rol') return;
    setPeek(null);
    setPhase('cark');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const value = draw(tahta.slices);
    setSpin((s) => ({ value, count: (s?.count ?? 0) + 1 }));
    const target = Math.min(player.at + value, goal);
    await wait(calm ? 600 : SPIN_MS + 350);
    if (!alive.current) return;
    setPhase('yuruyor');
    if (!calm) for (let at = player.at + 1; at < target; at++) { put(at); await wait(170); if (!alive.current) return; }
    put(target);
    await wait(calm ? 0 : 260);
    if (!alive.current) return;
    setShown(!group || tahta !== KLASIK);
    setPhase('kart');
  }

  function next() {
    setPhase('rol');
    setPeek(null);
    setGame((g) => {
      for (let i = 1; i <= g.players.length; i++) {
        const turn = (g.turn + i) % g.players.length;
        if (g.players[turn].at < goal) return { ...g, turn };
      }
      return g;
    });
  }

  async function restart() {
    if (finished || await confirm({ title: 'Baştan başla', message: 'Bu oyun kapanır.', confirmLabel: 'Baştan başla' })) { store(SAVE, null); onReset(); }
  }

  const muhurSec = (muhur: number) => setGame((g) => ({ ...g, players: g.players.map((p) => ({ ...p, muhur })) }));

  const quote = !tahta.cocuk && tahta.ilke ? principleBySlug(tahta.ilke)?.quote : undefined;
  const looked = peek ? square(peek) : null;
  const lookedLink = peek ? linkAt(peek) : undefined;
  const kart = phase === 'kart' || looked !== null;
  const basta = player.at === start;
  const hal = looked ? `bak-${looked.n}` : phase === 'kart' ? `kart-${player.at}` : `sira-${game.turn}`;
  const el = useGorunur(`${hal}-${shown}`);
  return <Kitap sol={<Board tahta={tahta} players={game.players} turn={game.turn} hizli={phase === 'yuruyor'} focus={peek ?? (phase === 'kart' ? player.at : undefined)} onPick={oynuyor ? undefined : (n) => setPeek(peek === n ? null : n)} />}>
    {group && <ul className="satranc-players" ref={list}>{game.players.map((p, i) => <li key={i} className={i === game.turn && !finished ? 'is-turn' : ''}><Muhur player={p} i={i} />{p.name}{p.at === goal && <small>vardı</small>}</li>)}</ul>}
    <div ref={el} className={`satranc-el${kart || finished ? ' is-kart' : ''}`}>
      {phase !== 'kart' && finished && !looked && <Bulusma players={game.players} />}
      {(phase === 'kart' || !finished) && <Wheel slices={tahta.slices} cocuk={tahta.cocuk} spin={spin} onSpin={phase === 'rol' ? () => void roll() : undefined} />}
      <section className="satranc-yazi" aria-live="polite"><div key={hal} className="satranc-acilis">
        {looked ? <>
          <small className="eyebrow">{looked.n}. kare</small>
          <h2>{looked.resim} {looked.ad}</h2>
          <p>{sade(looked)}{looked.anlam}</p>
          {lookedLink && <Neden link={lookedLink}> ({square(lookedLink.to).ad})</Neden>}
          <div className="row"><button type="button" className="button secondary" onClick={() => setPeek(null)}>Oyuna dön</button><Dinle metin={soz(looked.ad, looked.sade, looked.anlam, lookedLink?.neden)} /></div>
        </> : phase === 'kart' ? <>
          <small className="eyebrow">{spin && `${spin.value} geldi · `}{player.at === goal ? 'yolun sonu' : `${player.at}. kare`}</small>
          <h2>{place.resim} {place.ad}</h2>
          {shown
            ? <p>{sade(place)}{place.anlam}</p>
            : <><p>{player.name}, sence ne demek?</p><button type="button" className="button secondary" onClick={() => setShown(true)}>Anlamını aç</button></>}
          {shown && link && <Neden link={link} />}
          {shown && !link && <p className="satranc-ask">{place.soru}</p>}
          {shown && <div className="row">
            {link ? <button type="button" className="button" onClick={() => put(link.to)}>{square(link.to).ad} karesine {isArrow(link) ? 'çık' : 'in'}</button> : <button type="button" className="button" onClick={next}>Devam</button>}
            <Dinle metin={soz(place.ad, place.sade, place.anlam, link ? link.neden : place.soru)} />
          </div>}
        </> : finished ? <>
          <small className="eyebrow">Yolun sonu</small>
          <h2>{group ? 'Hepiniz vardınız' : 'Vardın'}</h2>
          <p>{group ? 'Hangi karede en çok konuştunuz?' : 'Bir dahaki sefere bir dostunla oyna.'}</p>
          {quote && <blockquote className="satranc-ask">{quote.text}<br /><small className="muted">{quote.source}</small></blockquote>}
          <button type="button" className="button" onClick={restart}>Yeni oyun</button>
        </> : <>
          <small className="eyebrow">{group ? `Sıra: ${player.name}` : `${player.at}. kare · ${place.ad}`}</small>
          <h2>{tahta === KLASIK && basta ? 'Yol pişmanlıkla başlar' : tahta.id === 'urefa-cocuk' && basta ? 'Yol güzellikle başlar' : group ? place.ad : 'Sıra sende'}</h2>
          <button type="button" className="button satranc-roll" disabled={phase !== 'rol'} onClick={() => void roll()}>Çarkı çevir</button>
        </>}
      </div></section>
      {!group && basta && !spin && phase === 'rol' && !looked && <div className="satranc-muhurler" role="group" aria-label="Mührünü seç">{MUHURLER.map((m, i) => <button key={m.ad} type="button" aria-label={m.ad} aria-pressed={(player.muhur ?? 0) === i} onClick={() => muhurSec(i)}><Muhur player={{ name: m.ad, at: 1, muhur: i }} i={i} /></button>)}</div>}
    </div>
    {!finished && <button type="button" className="button ghost small satranc-bastan" onClick={() => void restart()}><RotateCcw size={14} />Baştan başla</button>}
  </Kitap>;
}

// ---------------------------------------------------------------------------
export function SatrancPage() {
  // Kap sunucudan gelir: oyun yüklenmeden önce de çerçeve sahnenin rengindedir.
  return <div className="satranc-mekan"><Suspense><Satranc /></Suspense></div>;
}

function Satranc() {
  const router = useRouter();
  const room = useSearchParams().get('oyun');
  const [view, setView] = useState<'bekle' | 'ders' | 'kur' | 'oyna'>('bekle');
  const [game, setGame] = useState<Game | null>(null);
  const [tahta, setTahta] = useState<Tahta>(KLASIK);
  const [yol, setYol] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = load();
      let seen = false;
      try { seen = localStorage.getItem(SEEN) === '1'; } catch { /* gizli pencere */ }
      setGame(saved);
      setTahta(tahtaBul(saved?.tahta) ?? KLASIK);
      setView(saved ? 'oyna' : seen ? 'kur' : 'ders');
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  // Telefonda tarayıcının çubuğu da sahnenin rengini alır.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const renk = meta?.getAttribute('content');
    meta?.setAttribute('content', '#1c0d05');
    return () => { if (renk) meta?.setAttribute('content', renk); };
  }, []);

  function start(players: Omit<Player, 'at'>[]) {
    setGame({ tahta: tahta.id, players: players.map((p) => ({ ...p, at: tahta.start })), turn: 0 });
    setView('oyna');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const listed = room ? KLASIK : tahta;
  return <article className="satranc">
    <Sahne cocuk={listed.cocuk} yol={view === 'oyna' ? yol : 0} />
    <MakamHeader room="/satranc" />
    {view === 'ders' && <Lesson tahta={listed} onDone={() => { store(SEEN, '1'); setView(game ? 'oyna' : 'kur'); }} />}
    {room && (view === 'kur' || view === 'oyna') && <RemoteRoom key={room} id={room} onExit={() => router.replace('/satranc')} />}
    {!room && view === 'kur' && <Setup tahta={tahta} onPick={setTahta} onStart={start} />}
    {!room && view === 'oyna' && game && <Play initial={game} onYol={setYol} onReset={() => { setGame(null); setView('kur'); }} />}
    {(view === 'kur' || view === 'oyna') && <footer className="satranc-foot">
      <button type="button" className="text-link" onClick={() => { setGame(load()); setView('ders'); window.scrollTo({ top: 0, behavior: 'instant' }); }}>Nasıl oynanır?</button>
      <details><summary>Bütün kareler</summary><dl>{listed.squares.map((s) => <div key={s.n}><dt>{s.n}. {s.resim} {s.ad}</dt><dd>{s.sade && `${s.sade}. `}{s.anlam}</dd></div>)}</dl></details>
      <details><summary>Kaynağı</summary>{listed !== KLASIK && <p>Bu tahtayı eski oyundan ilhamla biz hazırladık; bütün sözleri bize ait.</p>}<p>Osmanlı’da “Şatranc-ı Urefâ” adıyla oynanmıştır. İbnü’l-Arabî’ye atfedilir, bu kesin değildir. Büyük oyunda karelerin sırası, oklar ve yılanlar eski bir Osmanlı levhasından alındı (EKEV Akademi Dergisi, 65, 2016). Kısa açıklamalar ve sorular bize ait.</p></details>
    </footer>}
  </article>;
}
