'use client';
import { useEffect, useState } from 'react';
import { usePrefs } from './PrefsProvider';

export default function GatewayStatus() {
  const { t } = usePrefs();
  const [state, setState] = useState('checking');
  async function check() {
    setState('checking');
    try {
      const d = await (await fetch('/api/whatsapp/status')).json();
      setState(d.connected ? 'connected' : d.reachable ? 'unlinked' : 'offline');
    } catch { setState('offline'); }
  }
  useEffect(() => { check(); }, []);
  const label = t(`gateway.${state}`);
  return <button type="button" className={`gateway is-${state}`} onClick={check} title={`${label}. ${t('gateway.refresh')}`}>
    <span className="gateway-dot" aria-hidden="true" /><span className="label" role="status">{label}</span>
  </button>;
}
