'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest, useWorkspace } from '@/components/providers';

// Cinsiyetini henüz seçmemiş üyeye bir kez sorulur. Seçene kadar Kardeşlik ve yazışma kapalıdır.
export function GenderPrompt() {
  const { session, refresh, notify } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<'kadin' | 'erkek' | ''>('');
  const profile = session.profile;
  if (!session.user || !profile || profile.gender !== null) return null;

  async function save() {
    if (!choice) return;
    setBusy(true);
    try {
      await apiRequest('/api/profile/gender', 'POST', { gender: choice });
      await refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  return createPortal(<div className="dialog-backdrop">
    <div className="dialog gender-dialog" role="dialog" aria-modal="true" aria-labelledby="gender-title">
      <h2 id="gender-title">Haremlik-selamlık</h2>
      <p className="muted">Kardeşlikte hanımlar hanımlarla, beyler beylerle yazışır. Bir kez seçilir.</p>
      <div className="gender-choice" role="radiogroup">
        <button type="button" role="radio" aria-checked={choice === 'kadin'} className={`gender-card${choice === 'kadin' ? ' is-active' : ''}`} onClick={() => setChoice('kadin')}>Hanım</button>
        <button type="button" role="radio" aria-checked={choice === 'erkek'} className={`gender-card${choice === 'erkek' ? ' is-active' : ''}`} onClick={() => setChoice('erkek')}>Bey</button>
      </div>
      <button type="button" className="button full-width" disabled={!choice || busy} onClick={() => void save()}>{busy ? 'Bir an…' : 'Kaydet'}</button>
    </div>
  </div>, document.body);
}
