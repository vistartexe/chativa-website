'use client';
import { usePrefs } from './PrefsProvider';

export default function GatewayStatus({ state, onRefresh: check }) {
  const { t } = usePrefs();
  const label = t(`gateway.${state}`);
  return <button type="button" className={`gateway is-${state}`} onClick={check} title={`${label}. ${t('gateway.refresh')}`}>
    <span className="gateway-dot" aria-hidden="true" /><span className="label" role="status">{label}</span>
  </button>;
}
