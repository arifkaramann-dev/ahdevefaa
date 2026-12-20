'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpenCheck, Check, CheckCircle2, Circle, Lock, NotebookPen, Repeat, ShieldCheck } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';

type LessonState = 'published' | 'changed' | 'withdrawn' | 'draft';
type Mektep = { number: number; name: string; subtitle: string };
type Summary = { slug: string; number: number; title: string; mektep: Mektep; purpose: string; state: LessonState; progress: { read: boolean; assessed: boolean; practiced: boolean } | null };
type Overview = { signedIn: boolean; reviewer: boolean; schemaReady: boolean; title: string; subtitle: string; principle: string; lessons: Summary[] };
type Section = { key: string; title: string; body: string; items: string[] };
type LessonDetail = {
  signedIn: boolean;
  reviewer: boolean;
  lesson: { slug: string; number: number; title: string; mektep: Mektep; sections: Section[]; hash: string };
  state: LessonState;
  review: { status: string; note: string; reviewed_at: string; reviewer: string | null } | null;
  reviewChecklist: string[];
  progress: { read_at: string | null; assessed_at: string | null; practiced_at: string | null } | null;
  answers: Record<string, string>;
  previous: { slug: string; number: number; title: string } | null;
  next: { slug: string; number: number; title: string } | null;
};

const STATE_LABEL: Record<LessonState, { label: string; tone: string }> = {
  published: { label: 'Yayında', tone: '' },
  changed: { label: 'Metin değişti · yeniden onay gerekli', tone: 'gold' },
  withdrawn: { label: 'Yayından kaldırıldı', tone: 'alert' },
  draft: { label: 'İnceleme bekliyor', tone: 'gold' },
};
const pad = (value: number) => String(value).padStart(2, '0');
const dateLabel = (value: string) => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date(value));

/** Renders the small markdown subset used in lesson texts without injecting HTML. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => (part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : <Fragment key={index}>{part}</Fragment>));
}
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let paragraph: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push(<p key={blocks.length}>{inline(paragraph.join(' '))}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (list) {
      const items = list.items.map((item, index) => <li key={index}>{inline(item)}</li>);
      blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    }
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const bullet = line.match(/^-\s+(.*)$/);
    const numbered = line.match(/^\d+\.\s+(.*)$/);
    if (!line) { flushParagraph(); flushList(); continue; }
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flushList();
    const heading = line.match(/^\*\*([^*]+)\*\*$/);
    if (heading) { flushParagraph(); blocks.push(<h3 key={blocks.length}>{heading[1]}</h3>); continue; }
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return <div className="lesson-prose">{blocks}</div>;
}

export function MektepPage() {
  const params = useSearchParams();
  const slug = params.get('ders');
  return slug ? <LessonView key={slug} slug={slug} /> : <MektepOverview />;
}

function MektepOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    apiRequest('/api/mektep', 'GET').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Mektep yüklenemedi.'));
  }, []);
  if (error) return <section className="readable-page"><h1>Mektep.</h1><div className="form-error" role="alert">{error}</div></section>;
  if (!data) return <section className="readable-page"><h1>Mektep.</h1><p className="muted">Yükleniyor…</p></section>;

  const groups = data.lessons.reduce<Array<{ mektep: Mektep; lessons: Summary[] }>>((acc, lesson) => {
    const group = acc.find((item) => item.mektep.number === lesson.mektep.number);
    if (group) group.lessons.push(lesson); else acc.push({ mektep: lesson.mektep, lessons: [lesson] });
    return acc;
  }, []);
  const published = data.lessons.filter((lesson) => lesson.state === 'published').length;
  const completed = data.lessons.filter((lesson) => lesson.progress?.read && lesson.progress.assessed && lesson.progress.practiced).length;
  const waiting = data.lessons.length - published;

  return <section className="readable-page" style={{ maxWidth: 980 }}>
    <div className="eyebrow"><span />BİRLİKTE OKUYALIM</div>
    <h1>Mektep.</h1>
    <p>Burada dersler bir kürsüden verilmez; birlikte okunur, birlikte düşünülür, birlikte yaşanmaya çalışılır. {data.subtitle}: şeriat, tarikat, hakikat, marifet ile imar ve maişet alanlarında beş mektep. Her derste bir anlatım, ayet ve hadis çalışması, bir uygulama ve kendine sorulacak sorular var. Dilediğin dersten başlayabilirsin; önerilen sıra aşağıdaki gibidir.</p>
    <blockquote className="mektep-principle">Maksat öğretmek değil, beraber öğrenmek. Her ders bir sohbetin, bir sorunun, bir uygulamanın başlangıcıdır.</blockquote>
    {!data.schemaReady && <div className="schema-alert">Mektep veritabanı henüz hazır değil; kısa süre içinde açılacak.</div>}
    {data.reviewer && waiting > 0 && <div className="schema-alert"><ShieldCheck size={14} style={{ verticalAlign: '-2px' }} /> İnceleyici olarak {waiting} dersi görebiliyorsunuz. Bu dersler onayınız olmadan üyelere açılmaz: dersi açın, yayınlama kontrolünü yapın ve onaylayın.</div>}
    {!data.reviewer && published === 0 && <div className="empty-state" style={{ marginTop: 18 }}>Dersler yayınlanmadan önce alanında yetkin bir hoca tarafından inceleniyor; ayet ve hadis kaynakları tek tek kontrol ediliyor. Onaylanan dersler burada açılacak.</div>}
    {data.signedIn ? published > 0 && <p className="muted" style={{ marginTop: 14 }}>{completed > 0 ? `${data.lessons.length} dersten ${completed} tanesini tamamladın. Acele yok; her ders kendi zamanında.` : 'Bir ders; okuma, değerlendirme ve uygulama adımlarını kendin işaretlediğinde tamamlanmış sayılır. Not verilmez, puanlanmaz.'}</p>
      : <p className="muted" style={{ marginTop: 14 }}>Dersleri herkes okuyabilir. Cevaplarını saklamak ve ilerlemeni görmek için <Link href="/login" className="text-link" style={{ fontSize: 'inherit' }}>giriş yap</Link>.</p>}

    <div className="stack" style={{ marginTop: 22 }}>
      {groups.map(({ mektep, lessons }) => <article className="card mektep-card" key={mektep.number}>
        <header><small>{pad(mektep.number)} · MEKTEP</small><h2>{mektep.name}</h2><p>{mektep.subtitle}</p></header>
        <ol className="lesson-list">
          {lessons.map((lesson) => {
            const open = lesson.state === 'published' || data.reviewer;
            const steps = lesson.progress ? [lesson.progress.read, lesson.progress.assessed, lesson.progress.practiced] : [false, false, false];
            const content = <>
              <span className="lesson-number">{pad(lesson.number)}</span>
              <span className="lesson-text"><strong>{lesson.title}</strong><small>{lesson.purpose.slice(0, 140)}{lesson.purpose.length > 140 ? '…' : ''}</small></span>
              <span className="lesson-meta">
                {lesson.state !== 'published' && (data.reviewer ? <span className={`tag ${STATE_LABEL[lesson.state].tone}`}>{STATE_LABEL[lesson.state].label}</span> : <span className="tag"><Lock size={11} />İncelemede</span>)}
                {data.signedIn && lesson.state === 'published' && <span className="lesson-steps" aria-label={`${steps.filter(Boolean).length} / 3 adım`}>{steps.map((done, index) => done ? <CheckCircle2 key={index} size={14} /> : <Circle key={index} size={14} />)}</span>}
              </span>
            </>;
            return <li key={lesson.slug}>{open ? <Link href={`/mektep?ders=${lesson.slug}`} className="lesson-row">{content}</Link> : <div className="lesson-row is-locked" aria-disabled="true">{content}</div>}</li>;
          })}
        </ol>
      </article>)}
    </div>
  </section>;
}

function LessonView({ slug }: { slug: string }) {
  const router = useRouter();
  const { notify, confirm } = useWorkspace();
  const [data, setData] = useState<LessonDetail | null>(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [checks, setChecks] = useState<boolean[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next: LessonDetail = await apiRequest(`/api/mektep?ders=${encodeURIComponent(slug)}`, 'GET');
      setData(next);
      setAnswers(next.answers);
      setSaved(next.answers);
      setChecks(next.reviewChecklist.map(() => false));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ders yüklenemedi.');
    }
  }, [slug]);
  useEffect(() => { void load(); window.scrollTo({ top: 0 }); }, [load]);

  if (error) return <section className="readable-page"><Link href="/mektep" className="text-link"><ArrowLeft size={14} />Mektep</Link><div className="form-error" role="alert" style={{ marginTop: 18 }}>{error}</div></section>;
  if (!data) return <section className="readable-page"><p className="muted">Ders yükleniyor…</p></section>;

  const { lesson } = data;
  const section = (key: string) => lesson.sections.find((item) => item.key === key);
  const assessment = section('degerlendirme')?.items ?? [];
  const muhasebe = section('muhasebe')?.items ?? [];
  const practice = section('uygulama');
  const progress = { read: Boolean(data.progress?.read_at), assessed: Boolean(data.progress?.assessed_at), practiced: Boolean(data.progress?.practiced_at) };
  const allAssessed = assessment.every((_, index) => (answers[`d${index + 1}`] ?? '').trim());
  const canWork = data.signedIn;

  async function saveAnswer(key: string) {
    const value = (answers[key] ?? '').trim();
    if (value === (saved[key] ?? '').trim()) return;
    setSavingKey(key);
    try {
      await apiRequest('/api/mektep', 'POST', { action: 'answer', slug: lesson.slug, key, body: value });
      setSaved((current) => ({ ...current, [key]: value }));
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Cevap kaydedilemedi.');
    } finally {
      setSavingKey(null);
    }
  }

  async function mark(step: 'read' | 'assessed' | 'practiced', done: boolean) {
    setBusy(true);
    try {
      await apiRequest('/api/mektep', 'POST', { action: 'mark', slug: lesson.slug, step, done });
      await load();
      if (done && step !== 'read') {
        const after = { ...progress, [step]: true };
        if (after.read && after.assessed && after.practiced) notify('Bu dersi tamamladın. Emeğine sağlık.');
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'İlerleme kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function addRoutine() {
    if (!practice) return;
    const today = new Date();
    const key = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const end = new Date(today);
    end.setDate(end.getDate() + 6);
    try {
      await apiRequest('/api/routines', 'POST', {
        action: 'create', title: `Mektep · Ders ${pad(lesson.number)} uygulaması`.slice(0, 160), description: practice.body.replace(/\*\*/g, '').slice(0, 2000),
        kind: 'habit', frequency: 'daily', start_date: key(today), due_date: key(end), color: 'gold',
      });
      notify('Uygulama 7 günlük bir alışkanlık olarak Rutinlerim\'e eklendi.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Rutin eklenemedi.');
    }
  }

  async function review(publish: boolean) {
    const ok = await confirm(publish
      ? { title: 'Dersi yayınla', message: `Ders ${pad(lesson.number)} şu anki metniyle tüm üyelere açılacak. Metin sonradan değişirse ders yeniden onay bekler.`, confirmLabel: 'Onayla ve yayınla' }
      : { title: 'Yayından kaldır', message: 'Ders üyelere kapanacak. Üyelerin cevapları silinmez.', confirmLabel: 'Yayından kaldır', danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      await apiRequest('/api/mektep', 'POST', { action: 'review', slug: lesson.slug, hash: lesson.hash, publish, note: note.trim() });
      notify(publish ? 'Ders yayınlandı.' : 'Ders yayından kaldırıldı.');
      setNote('');
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'İnceleme kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  const answerField = (key: string, label: ReactNode, placeholder: string) => <div className="field lesson-answer" key={key}>
    <label htmlFor={`answer-${key}`}>{label}</label>
    <textarea id={`answer-${key}`} rows={3} maxLength={5000} disabled={!canWork} placeholder={canWork ? placeholder : 'Cevap yazmak için giriş yapın.'}
      value={answers[key] ?? ''} onChange={(event) => setAnswers({ ...answers, [key]: event.target.value })} onBlur={() => void saveAnswer(key)} />
    <small>{savingKey === key ? 'Kaydediliyor…' : (saved[key] ?? '') && (saved[key] ?? '').trim() === (answers[key] ?? '').trim() ? 'Kaydedildi · yalnızca sana görünür' : ''}</small>
  </div>;

  const stepButton = (step: 'read' | 'assessed' | 'practiced', done: boolean, label: string, disabled = false) => canWork && <button type="button" className={`button ${done ? 'secondary' : ''}`} disabled={busy || disabled} onClick={() => void mark(step, !done)}>
    {done ? <><Check size={15} />{label} · geri al</> : label}
  </button>;

  return <article className="readable-page lesson-page">
    <Link href="/mektep" className="text-link"><ArrowLeft size={14} />Mektep</Link>
    <div className="eyebrow" style={{ marginTop: 22 }}><span />{pad(lesson.mektep.number)} · {lesson.mektep.name.toLocaleUpperCase('tr-TR')} MEKTEBİ · {lesson.mektep.subtitle.toLocaleUpperCase('tr-TR')}</div>
    <h1><small className="lesson-kicker">Ders {pad(lesson.number)}</small>{lesson.title}</h1>

    {data.reviewer && <section className="card review-panel">
      <div className="row spread"><strong><ShieldCheck size={16} style={{ verticalAlign: '-3px' }} /> Yayınlama kontrolü</strong><span className={`tag ${STATE_LABEL[data.state].tone}`}>{STATE_LABEL[data.state].label}</span></div>
      {data.review && <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>Son inceleme: {data.review.reviewer ?? 'bir inceleyici'}, {dateLabel(data.review.reviewed_at)}{data.review.note ? ` — “${data.review.note}”` : ''}</p>}
      {data.state !== 'published' && <>
        <p style={{ fontSize: 13 }}>Ders üyelere açılmadan önce aşağıdakilerin her birini kontrol edin:</p>
        <div className="stack" style={{ gap: 2 }}>
          {data.reviewChecklist.map((item, index) => <label className="check-label" style={{ margin: 0, fontSize: 13, color: 'inherit' }} key={index}>
            <input type="checkbox" checked={checks[index] ?? false} onChange={() => setChecks(checks.map((value, i) => (i === index ? !value : value)))} />{item}
          </label>)}
        </div>
        <div className="field" style={{ marginTop: 12 }}><label htmlFor="review-note">İnceleme notu (isteğe bağlı)</label><input id="review-note" value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder="Ör. Kaynaklar kontrol edildi; Ders 02'deki kader bölümüne ekol notu eklenmeli." /></div>
        <button type="button" className="button" disabled={busy || checks.some((value) => !value)} onClick={() => void review(true)}>Onayla ve yayınla</button>
        <p className="muted" style={{ fontSize: 12 }}>Metinde düzeltme gerekiyorsa yönetim panelindeki Geliştirme sekmesinden isteyebilirsiniz; düzeltilen ders yeniden onayınıza gelir.</p>
      </>}
      {data.state === 'published' && <button type="button" className="button secondary small danger" disabled={busy} onClick={() => void review(false)}>Yayından kaldır</button>}
    </section>}
    {!data.reviewer && data.review?.reviewer && <p className="muted" style={{ fontSize: 12 }}>Bu ders {data.review.reviewer} tarafından {dateLabel(data.review.reviewed_at)} tarihinde incelenerek yayınlandı.</p>}

    {section('amac') && <p className="lesson-lead">{section('amac')!.body}</p>}
    {section('kazanimlar') && <section className="card"><h2>Kazanımlar</h2><Markdown text={section('kazanimlar')!.body} /></section>}

    {section('anlatim') && <section><h2>Konu anlatımı</h2><Markdown text={section('anlatim')!.body} /></section>}
    {section('ayetler') && <section className="card"><h2>{section('ayetler')!.title}</h2><Markdown text={section('ayetler')!.body} /><p className="muted" style={{ fontSize: 12 }}>Ayetleri bir meal ve tefsir eşliğinde, hadisleri kaynağından okumanı tavsiye ederiz.</p></section>}
    {canWork && <div className="lesson-step"><BookOpenCheck size={18} /><span>Anlatımı ve ayet çalışmasını okudun mu?</span>{stepButton('read', progress.read, 'Okudum')}</div>}

    {canWork && <p className="lesson-privacy">Aşağıdaki cevapların yalnızca sana görünür: hocan da yöneticiler de göremez. Not verilmez, puanlanmaz. Yazdıkların, alandan çıktığında kendiliğinden kaydedilir.</p>}

    {assessment.length > 0 && <section className="card">
      <h2>Değerlendirme</h2>
      <p className="muted" style={{ fontSize: 13 }}>Öğrendiklerini kendi cümlelerinle anlat.</p>
      {assessment.map((question, index) => answerField(`d${index + 1}`, inline(question), 'Kendi cümlelerinle…'))}
      {canWork && <div className="row">{stepButton('assessed', progress.assessed, 'Değerlendirmeyi tamamladım', !progress.assessed && !allAssessed)}{!progress.assessed && !allAssessed && <small className="muted">Bütün soruları cevapladığında işaretleyebilirsin.</small>}</div>}
    </section>}

    {practice && <section className="card">
      <h2>Uygulama</h2>
      <Markdown text={practice.body} />
      {answerField('u1', 'Uygulama notlarım', 'Ne yaptın, ne fark ettin?')}
      {canWork && <div className="row">
        {stepButton('practiced', progress.practiced, 'Uygulamayı tamamladım')}
        <button type="button" className="button secondary small" onClick={() => void addRoutine()}><Repeat size={13} />7 gün için Rutinlerime ekle</button>
      </div>}
    </section>}

    {muhasebe.length > 0 && <section className="card">
      <h2><NotebookPen size={20} style={{ verticalAlign: '-3px' }} /> Muhasebe</h2>
      <p className="muted" style={{ fontSize: 13 }}>Bu sorular kendinle baş başa kalman için. İstersen cevapla, istersen yalnızca üzerinde düşün.</p>
      {muhasebe.map((question, index) => answerField(`m${index + 1}`, inline(question), 'Dilersen buraya yaz…'))}
    </section>}

    {section('kaynaklar') && <section><h2>Kaynaklar</h2><Markdown text={section('kaynaklar')!.body} /></section>}

    <nav className="lesson-nav" aria-label="Dersler arası geçiş">
      {data.previous ? <button type="button" className="button secondary" onClick={() => router.push(`/mektep?ders=${data.previous!.slug}`)}><ArrowLeft size={15} />Ders {pad(data.previous.number)}</button> : <span />}
      {data.next ? <button type="button" className="button secondary" onClick={() => router.push(`/mektep?ders=${data.next!.slug}`)}>Ders {pad(data.next.number)}<ArrowRight size={15} /></button> : <Link href="/mektep" className="button secondary">Mektebe dön</Link>}
    </nav>
  </article>;
}
