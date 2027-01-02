'use client';
import { useEffect, useState } from 'react';
import { usePrefs } from './PrefsProvider';

export default function SetupBanner({ tab, go }) {
  const { t } = usePrefs();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    fetch('/api/settings/integrations').then((r) => r.json())
      .then((d) => setMissing(Boolean(d.configured) && !(d.configured.supabase_url && d.configured.supabase_service_key))).catch(() => {});
  }, [tab]);
  if (!missing || tab === 'Settings') return null;
  return <p className="alert tone-warning" role="status"><span>{t('integrations.setup')}</span>
    <button type="button" className="inline-action" onClick={() => go('Settings')}>{t('common.goTo', { page: t('page.Settings') })}</button></p>;
}
