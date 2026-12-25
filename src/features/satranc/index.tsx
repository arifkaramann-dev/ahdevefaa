'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, RotateCcw, Smartphone, UserRound, UsersRound, X } from 'lucide-react';
import { MakamHeader } from '@/components/makam';
import { useWorkspace } from '@/components/providers';
import { GOAL, SQUARES, START, advance, isArrow, linkAt, square } from '@/lib/satranc';
import { Board, Die, colorOf, die, wait, type Player } from './board';
import { RemoteFriends, RemoteGames, RemoteRoom } from './remote';

/** acik: taş kareye varmış ama kart henüz kapatılmamış (yenileyince yılandan kaçılmasın). */
type Game = { players: Player[]; turn: number; acik?: boolean };
/** rol: zar bekleniyor · yuruyor: taş ilerliyor · kart: kare okunuyor */
type Phase = 'rol' | 'yuruyor' | 'kart';

const SAVE = 'ahde-satranc';
const SEEN = 'ahde-satranc-tur';

function load(): Game | null {
  try {
    const game = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Game | null;
    const ok = game && Array.isArray(game.players) && game.players.length > 0
      && game.players.every((p) => typeof p.name === 'string' && Number.isInteger(p.at) && p.at >= 1 && p.at <= GOAL)
      && Number.isInteger(game.turn) && game.turn >= 0 && game.turn < game.players.length;
    return ok ? game : null;
  } catch { return null; }
}
const store = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* gizli pencere: kayıt tutulmaz */ }
};

// ---------------------------------------------------------------------------
// İlk kez gelen için: kuralları okutmadan, tahtanın üstünde dört adımda gösterir.
const LESSON: { at: number; to?: number; title: string; text: string }[] = [
  { at: GOAL, title: 'Buraya varacaksın', text: 'En üstteki kare Visâl, yani kavuşma. Oyun orada biter.' },
  { at: START, to: 12, title: 'Zar at, yürü', text: 'İki zar atarsın, toplamı kadar ilerlersin. Her karede bir hâl yazar.' },
  { at: 24, to: 31, title: 'Ok yukarı çıkarır', text: 'Okun başladığı kareye gelirsen ucuna çıkarsın.' },
  { at: 47, to: 18, title: 'Yılan aşağı indirir', text: 'Yılanın başına gelirsen kuyruğuna inersin. Düşmek oyunun parçası; zarı yine atarsın.' },
];

function Lesson({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState(false);
  const current = LESSON[step];
  useEffect(() => {
    if (!LESSON[step].to) return;
    const timer = setTimeout(() => setMoved(true), 1100);
    return () => clearTimeout(timer);
  }, [step]);
  const last = step === LESSON.length - 1;
  return <div className="satranc-layout">
    <Board players={step === 0 ? [] : [{ name: '', at: moved && current.to ? current.to : current.at }]} turn={0} focus={current.at} />
    <section className="card satranc-card" aria-live="polite">
      <small className="eyebrow">Nasıl oynanır · {step + 1}/{LESSON.length}</small>
      <h2>{current.title}</h2>
      <p>{current.text}</p>
      <div className="row">
        <button type="button" className="button" onClick={() => { if (last) onDone(); else { setMoved(false); setStep(step + 1); } }}>{last ? 'Oyuna geç' : 'Devam'}</button>
        {!last && <button type="button" className="button ghost" onClick={onDone}>Geç</button>}
      </div>
    </section>
  </div>;
}

// ---------------------------------------------------------------------------
function Setup({ onStart }: { onStart: (names: string[]) => void }) {
  const [mode, setMode] = useState<'sec' | 'beraber' | 'uzaktan'>('sec');
  const [names, setNames] = useState(['', '']);
  function submit(event: FormEvent) {
    event.preventDefault();
    onStart(names.map((name, i) => name.trim() || `${i + 1}. oyuncu`));
  }
  if (mode === 'uzaktan') return <RemoteFriends onCancel={() => setMode('sec')} />;
  if (mode === 'sec') return <div className="stack"><RemoteGames /><div className="satranc-setup">
    <button type="button" className="card satranc-mode" onClick={() => onStart(['Sen'])}><UserRound size={24} strokeWidth={1.5} /><strong>Tek başına</strong><span>Kendi hızında, düşünerek.</span></button>
    <button type="button" className="card satranc-mode" onClick={() => setMode('beraber')}><UsersRound size={24} strokeWidth={1.5} /><strong>Beraber</strong><span>Kaç kişi olursanız olun, aynı ekranda sırayla.</span></button>
    <button type="button" className="card satranc-mode" onClick={() => setMode('uzaktan')}><Smartphone size={24} strokeWidth={1.5} /><strong>Uzaktan</strong><span>Bir arkadaşınla, herkes kendi telefonunda.</span></button>
  </div></div>;
  return <form className="card stack satranc-names" onSubmit={submit}>
    <h2>Kimler oynuyor? <small className="muted">{names.length} kişi</small></h2>
    {names.map((name, i) => <div key={i} className="row satranc-name">
      <input className="app-input" value={name} maxLength={20} placeholder={`${i + 1}. oyuncu`} aria-label={`${i + 1}. oyuncunun adı`} autoFocus={i > 1 && i === names.length - 1} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
      {names.length > 2 && <button type="button" className="icon-button" aria-label={`${i + 1}. oyuncuyu çıkar`} onClick={() => setNames(names.filter((_, j) => j !== i))}><X size={18} /></button>}
    </div>)}
    <button type="button" className="button ghost small" onClick={() => setNames([...names, ''])}>Oyuncu ekle</button>
    <div className="row"><button className="button">Başla</button><button type="button" className="button ghost" onClick={() => setMode('sec')}>Vazgeç</button></div>
  </form>;
}

// ---------------------------------------------------------------------------
function Play({ initial, onReset }: { initial: Game; onReset: () => void }) {
  const { confirm } = useWorkspace();
  const [game, setGame] = useState(initial);
  const [phase, setPhase] = useState<Phase>(initial.acik ? 'kart' : 'rol');
  const [dice, setDice] = useState<[number, number] | null>(null);
  const [shown, setShown] = useState(initial.players.length === 1);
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
  const finished = game.players.every((p) => p.at === GOAL);
  const place = square(player.at);
  const link = linkAt(player.at);

  // Yalnız durulan hâl kaydedilir; yürürken sayfa kapanırsa zar atılmamış sayılır.
  useEffect(() => { if (phase !== 'yuruyor') store(SAVE, finished ? null : JSON.stringify({ ...game, acik: phase === 'kart' })); }, [game, phase, finished]);

  const put = useCallback((at: number) => setGame((g) => ({ ...g, players: g.players.map((p, i) => (i === g.turn ? { ...p, at } : p)) })), []);

  async function roll() {
    if (phase !== 'rol') return;
    setPeek(null);
    setPhase('yuruyor');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) for (let i = 0; i < 6; i++) { setDice([die(), die()]); await wait(80); if (!alive.current) return; }
    const result: [number, number] = [die(), die()];
    setDice(result);
    const target = advance(player.at, result[0] + result[1]);
    await wait(calm ? 200 : 450);
    if (!calm) for (let at = player.at + 1; at < target; at++) { if (!alive.current) return; put(at); await wait(170); }
    if (!alive.current) return;
    put(target);
    setShown(!group);
    setPhase('kart');
  }

  function next() {
    setPhase('rol');
    setPeek(null);
    setGame((g) => {
      for (let i = 1; i <= g.players.length; i++) {
        const turn = (g.turn + i) % g.players.length;
        if (g.players[turn].at < GOAL) return { ...g, turn };
      }
      return g;
    });
  }

  async function restart() {
    if (finished || await confirm({ title: 'Baştan başla', message: 'Bu oyun kapanır.', confirmLabel: 'Baştan başla' })) { store(SAVE, null); onReset(); }
  }

  const looked = peek ? square(peek) : null;
  const lookedLink = peek ? linkAt(peek) : undefined;
  return <div className="satranc-layout">
    <Board players={game.players} turn={game.turn} focus={peek ?? (phase === 'kart' ? player.at : undefined)} onPick={phase === 'yuruyor' ? undefined : (n) => setPeek(peek === n ? null : n)} />
    <div className="stack">
      {group && <ul className="satranc-players" ref={list}>{game.players.map((p, i) => <li key={i} className={i === game.turn && !finished ? 'is-turn' : ''}><i className="satranc-dot" style={{ background: colorOf(i) }} aria-hidden="true" />{p.name}{p.at === GOAL && <small>vardı</small>}</li>)}</ul>}
      <section className="card satranc-card" aria-live="polite">
        {looked ? <>
          <small className="eyebrow">{looked.n}. kare</small>
          <h2>{looked.ad}</h2>
          <p><strong>{looked.sade}.</strong> {looked.anlam}</p>
          {lookedLink && <p className={isArrow(lookedLink) ? 'satranc-why is-up' : 'satranc-why is-down'}>{isArrow(lookedLink) ? <ArrowUp size={16} /> : <ArrowDown size={16} />}{lookedLink.neden} ({square(lookedLink.to).ad})</p>}
          <button type="button" className="button secondary" onClick={() => setPeek(null)}>Oyuna dön</button>
        </> : phase === 'yuruyor' ? <>
          <div className="satranc-dice">{dice && dice.map((d, i) => <Die key={i} value={d} />)}</div>
          <p className="muted">{group ? `${player.name} yürüyor` : 'Yürüyorsun'}</p>
        </> : phase === 'kart' ? <>
          <small className="eyebrow">{dice && `${dice[0] + dice[1]} attı${group ? '' : 'n'} · `}{player.at === GOAL ? 'yolun sonu' : `${player.at}. kare`}</small>
          <h2>{place.ad}</h2>
          {shown
            ? <p><strong>{place.sade}.</strong> {place.anlam}</p>
            : <><p>{player.name}, sence ne demek?</p><button type="button" className="button secondary" onClick={() => setShown(true)}>Anlamını aç</button></>}
          {shown && link && <>
            <p className={isArrow(link) ? 'satranc-why is-up' : 'satranc-why is-down'}>{isArrow(link) ? <ArrowUp size={16} /> : <ArrowDown size={16} />}{link.neden}</p>
            <button type="button" className={`button${isArrow(link) ? '' : ' secondary'}`} onClick={() => put(link.to)}>{square(link.to).ad} karesine {isArrow(link) ? 'çık' : 'in'}</button>
          </>}
          {shown && !link && <>
            <p className="satranc-ask">{place.soru}</p>
            <button type="button" className="button" onClick={next}>Devam</button>
          </>}
        </> : finished ? <>
          <small className="eyebrow">Yolun sonu</small>
          <h2>{group ? 'Hepiniz vardınız' : 'Vardın'}</h2>
          <p>{group ? 'Hangi karede en çok konuştunuz?' : 'Bir dahaki sefere bir dostunla oyna.'}</p>
          <button type="button" className="button" onClick={restart}>Yeni oyun</button>
        </> : <>
          <small className="eyebrow">{group ? `Sıra: ${player.name}` : `${player.at}. kare · ${place.ad}`}</small>
          <h2>{player.at === START ? 'Yol pişmanlıkla başlar' : group ? place.ad : 'Sıra sende'}</h2>
          <button type="button" className="button satranc-roll" onClick={() => void roll()}>Zar at</button>
        </>}
      </section>
      {!finished && <button type="button" className="button ghost small" onClick={() => void restart()}><RotateCcw size={14} />Baştan başla</button>}
    </div>
  </div>;
}

// ---------------------------------------------------------------------------
export function SatrancPage() {
  return <Suspense><Satranc /></Suspense>;
}

function Satranc() {
  const router = useRouter();
  const room = useSearchParams().get('oyun');
  const [view, setView] = useState<'bekle' | 'ders' | 'kur' | 'oyna'>('bekle');
  const [game, setGame] = useState<Game | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = load();
      let seen = false;
      try { seen = localStorage.getItem(SEEN) === '1'; } catch { /* gizli pencere */ }
      setGame(saved);
      setView(saved ? 'oyna' : seen ? 'kur' : 'ders');
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  function start(names: string[]) {
    setGame({ players: names.map((name) => ({ name, at: START })), turn: 0 });
    setView('oyna');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  return <article className="satranc">
    <MakamHeader room="/satranc" />
    {view === 'ders' && <Lesson onDone={() => { store(SEEN, '1'); setView(game ? 'oyna' : 'kur'); }} />}
    {room && (view === 'kur' || view === 'oyna') && <RemoteRoom key={room} id={room} onExit={() => router.replace('/satranc')} />}
    {!room && view === 'kur' && <Setup onStart={start} />}
    {!room && view === 'oyna' && game && <Play initial={game} onReset={() => { setGame(null); setView('kur'); }} />}
    {(view === 'kur' || view === 'oyna') && <footer className="satranc-foot">
      <button type="button" className="text-link" onClick={() => { setGame(load()); setView('ders'); }}>Nasıl oynanır?</button>
      <details><summary>Bütün kareler</summary><dl>{SQUARES.map((s) => <div key={s.n}><dt>{s.n}. {s.ad}</dt><dd>{s.sade}. {s.anlam}</dd></div>)}</dl></details>
      <details><summary>Oyunun kaynağı</summary><p>Osmanlı’da “Şatranc-ı Urefâ” adıyla oynanmıştır. İbnü’l-Arabî’ye atfedilir, bu kesin değildir. Karelerin sırası, oklar ve yılanlar eski bir Osmanlı levhasından alındı (EKEV Akademi Dergisi, 65, 2016). Kısa açıklamalar ve sorular bize ait.</p></details>
    </footer>}
  </article>;
}
