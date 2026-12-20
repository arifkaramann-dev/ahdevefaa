'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { MessageSquareHeart, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';

// Sitenin her yerinde köşede duran "Bize yaz": öneri, şikâyet, hata, geliştirme isteği.
// Mesajları yalnızca yöneticiler okur.
const KINDS = [
  { id: 'oneri', label: 'Öneri', hint: 'Ne olsa güzel olur?' },
  { id: 'sikayet', label: 'Şikâyet', hint: 'Seni ne rahatsız etti?' },
  { id: 'hata', label: 'Hata', hint: 'Nerede, ne oldu?' },
  { id: 'gelistirme', label: 'Geliştirme isteği', hint: 'Neyi nasıl isterdin?' },
] as const;
type Kind = typeof KINDS[number]['id'];

export function FeedbackButton() {
  const { session } = useWorkspace();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>('oneri');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    text.current?.focus();
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (message.trim().length < 3) { setError('Birkaç kelime yaz.'); return; }
    setState('sending'); setError('');
    try {
      await apiRequest('/api/feedback', 'POST', { kind, message, page: path, ...(session.user ? {} : { contact }) });
      setState('sent'); setMessage(''); setContact('');
    } catch (err) {
      setState('idle');
      setError(err instanceof Error ? err.message : 'Mesajın gönderilemedi.');
    }
  }

  const current = KINDS.find((item) => item.id === kind)!;
  return <>
    <button type="button" className={`feedback-fab${open ? ' is-open' : ''}`} onClick={() => { setOpen((value) => !value); if (state === 'sent') setState('idle'); }} aria-expanded={open} aria-controls="feedback-panel">
      {open ? <X size={18} /> : <MessageSquareHeart size={18} />}<span>Bize yaz</span>
    </button>
    {open && typeof document !== 'undefined' && createPortal(<div id="feedback-panel" ref={panel} className="feedback-panel" role="dialog" aria-modal="false" aria-labelledby="feedback-title">
      <header><h2 id="feedback-title">Bize yaz</h2><button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Kapat"><X size={18} /></button></header>
      {state === 'sent'
        ? <div className="feedback-thanks"><p><strong>Eline sağlık.</strong> Mesajın bize ulaştı.</p><button type="button" className="button secondary small" onClick={() => setState('idle')}>Bir şey daha yaz</button></div>
        : <form onSubmit={send}>
          <p className="feedback-lead">Öneri, şikâyet, hata ya da istek; ne varsa yaz. Yöneticiler okur.</p>
          <div className="chip-row feedback-kinds" role="radiogroup" aria-label="Konu">
            {KINDS.map((item) => <button type="button" key={item.id} role="radio" aria-checked={kind === item.id} className={`chip${kind === item.id ? ' is-active' : ''}`} onClick={() => setKind(item.id)}>{item.label}</button>)}
          </div>
          <textarea ref={text} className="input" value={message} onChange={(event) => setMessage(event.target.value)} rows={5} maxLength={2000} placeholder={current.hint} aria-label="Mesajın" required />
          {!session.user && <input className="input" value={contact} onChange={(event) => setContact(event.target.value)} maxLength={200} placeholder="Sana dönmemizi istersen e-posta (isteğe bağlı)" aria-label="İletişim (isteğe bağlı)" inputMode="email" />}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="feedback-actions"><small className="muted">{session.user ? 'Adınla gider.' : 'İsimsiz gider.'}</small><button className="button small" disabled={state === 'sending'}>{state === 'sending' ? 'Gönderiliyor…' : 'Gönder'}</button></div>
        </form>}
    </div>, document.body)}
  </>;
}
