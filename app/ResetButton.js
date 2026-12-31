'use client';
import { useState } from 'react';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

export default function ResetButton({ onReset, disabled }) {
  const { t } = usePrefs();
  const [turns, setTurns] = useState(0);
  return <button type="button" className="icon-reset-btn" aria-label={t('common.reset')} title={t('common.reset')} disabled={disabled}
    onClick={() => { setTurns(turns + 1); onReset(); }}>
    <span key={turns} className={turns ? 'spin' : undefined}><Icon name="reset" /></span>
  </button>;
}
