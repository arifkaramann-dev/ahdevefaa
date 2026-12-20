'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Collection, SessionState, WorkspaceData } from '@/lib/types';
import { EMPTY_WORKSPACE } from '@/lib/types';

type WorkspaceContext = {
  session: SessionState;
  data: WorkspaceData;
  dataError: string;
  loading: boolean;
  refresh: () => Promise<void>;
  mutate: (collection: Collection, method: 'POST' | 'PATCH' | 'DELETE', data: Record<string, unknown>, id?: string) => Promise<boolean>;
  notify: (message: string) => void;
  /** In-app replacement for window.confirm. Resolves true when confirmed. */
  confirm: (options: ConfirmOptions | string) => Promise<boolean>;
  /** In-app replacement for window.prompt. Resolves null when cancelled. */
  prompt: (options: PromptOptions) => Promise<string | null>;
};
type ConfirmOptions = { title?: string; message: string; confirmLabel?: string; danger?: boolean };
type PromptOptions = { title: string; message?: string; placeholder?: string; confirmLabel?: string; minLength?: number; maxLength?: number };
type DialogState =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: 'prompt'; options: PromptOptions; resolve: (value: string | null) => void };
const INITIAL_SESSION: SessionState = { configured: false, user: null, profile: null, role: 'member', schemaReady: false };
const Context = createContext<WorkspaceContext | null>(null);

export async function apiRequest(url: string, method: string, data?: unknown) {
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Ahde-Request': '1' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const result = await response.json().catch(() => ({ error: 'Sunucudan yanıt alınamadı.' }));
  if (!response.ok) throw new Error(result.error || 'İşlem tamamlanamadı. Lütfen tekrar deneyin.');
  return result;
}

let globalConfirm: ((options: ConfirmOptions | string) => Promise<boolean>) | null = null;
/** Promise-based confirm usable outside React context (e.g. in props-driven components). */
export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  return globalConfirm ? globalConfirm(options) : Promise.resolve(false);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionState>(INITIAL_SESSION);
  const [data, setData] = useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [dataError, setDataError] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogText, setDialogText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestVersion = useRef(0);
  const lastRefreshAt = useRef(0);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 6000);
  }, []);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    lastRefreshAt.current = Date.now();
    try {
      const next: SessionState = await apiRequest('/api/session', 'GET');
      if (version !== requestVersion.current) return;
      // The shell should not wait for every personal collection to load.
      // Render navigation and the route as soon as the session is known;
      // workspace data is filled in immediately afterwards in the background.
      setSession(next);
      setLoading(false);
      setDataError('');
      if (next.user && next.schemaReady) {
        try {
          const workspace: WorkspaceData = await apiRequest('/api/workspace', 'GET');
          if (version !== requestVersion.current) return;
          setData(workspace);
        } catch (error) {
          if (version !== requestVersion.current) return;
          const message = error instanceof Error ? error.message : 'Kişisel veriler yüklenemedi.';
          setDataError(message);
          notify(message);
        }
      } else {
        setData(EMPTY_WORKSPACE);
        setDataError(next.error ?? 'Kişisel veri alanı henüz hazır değil.');
      }
    } catch (error) {
      if (version !== requestVersion.current) return;
      setSession(INITIAL_SESSION);
      setData(EMPTY_WORKSPACE);
      setDataError('Bağlantı kurulamadı. Lütfen yeniden deneyin.');
      notify(error instanceof Error ? error.message : 'Bağlantı kurulamadı.');
      setLoading(false);
    }
  }, [notify]);
  useEffect(() => {
    void refresh();
    const onFocus = () => {
      // Returning to the tab should refresh stale data, not trigger a request
      // on every focus event caused by menus, dialogs, or mobile keyboards.
      if (Date.now() - lastRefreshAt.current > 30_000) void refresh();
    };
    window.addEventListener('focus', onFocus);
    return () => { window.removeEventListener('focus', onFocus); if (timer.current) clearTimeout(timer.current); };
  }, [refresh]);
  const mutate = useCallback(async (collection: Collection, method: 'POST' | 'PATCH' | 'DELETE', payload: Record<string, unknown>, id?: string) => {
    try {
      await apiRequest('/api/records', method, { collection, ...(method === 'DELETE' ? {} : { data: payload }), ...(id ? { id } : {}) });
      await refresh();
      notify(method === 'DELETE' ? 'Kayıt silindi.' : 'Kaydınız güvenle saklandı.');
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Kayıt saklanamadı.');
      return false;
    }
  }, [notify, refresh]);
  const confirm = useCallback((options: ConfirmOptions | string) => new Promise<boolean>((resolve) => {
    setDialog({ kind: 'confirm', options: typeof options === 'string' ? { message: options } : options, resolve });
  }), []);
  const prompt = useCallback((options: PromptOptions) => new Promise<string | null>((resolve) => {
    setDialogText('');
    setDialog({ kind: 'prompt', options, resolve });
  }), []);
  useEffect(() => { globalConfirm = confirm; return () => { globalConfirm = null; }; }, [confirm]);
  const closeDialog = (accepted: boolean) => {
    if (!dialog) return;
    if (dialog.kind === 'confirm') dialog.resolve(accepted);
    else dialog.resolve(accepted ? dialogText.trim() : null);
    setDialog(null);
  };
  const promptTooShort = dialog?.kind === 'prompt' && dialogText.trim().length < (dialog.options.minLength ?? 1);
  return <Context.Provider value={{ session, data, dataError, loading, refresh, mutate, notify, confirm, prompt }}>
    {children}
    {dialog && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(false); }}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" onKeyDown={(event) => { if (event.key === 'Escape') closeDialog(false); }} onSubmit={(event) => { event.preventDefault(); if (!promptTooShort) closeDialog(true); }}>
        <h2 id="app-dialog-title">{dialog.options.title ?? 'Emin misiniz?'}</h2>
        {dialog.options.message && <p>{dialog.options.message}</p>}
        {dialog.kind === 'prompt' && <textarea autoFocus value={dialogText} onChange={(event) => setDialogText(event.target.value)} placeholder={dialog.options.placeholder} maxLength={dialog.options.maxLength ?? 1000} rows={3} />}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={() => closeDialog(false)}>Vazgeç</button>
          <button type="submit" autoFocus={dialog.kind === 'confirm'} disabled={promptTooShort} className={`button${dialog.kind === 'confirm' && dialog.options.danger ? ' danger' : ''}`}>{dialog.options.confirmLabel ?? (dialog.kind === 'confirm' ? 'Onayla' : 'Gönder')}</button>
        </div>
      </form>
    </div>}
    {toast && <div className="toast" role="status"><span>{toast}</span><button aria-label="Bildirimi kapat" onClick={() => setToast('')}>×</button></div>}
  </Context.Provider>;
}

export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw new Error('Workspace provider is required');
  return context;
}
