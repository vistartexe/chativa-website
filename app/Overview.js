'use client';
import { summary } from '../lib/stats';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

export default function Overview({ messages, go }) {
  const { t } = usePrefs();
  const s = summary(messages);
  const percent = (n) => n === null ? t('overview.noData') : `${Math.round(n * 100)}%`;
  return <>
    <dl>
      {[['Drafts', 'overview.pending', s.pending], ['send', 'overview.sent', s.sent], ['external', 'overview.openRate', percent(s.openRate)],
        ['clock', 'overview.unscheduled', s.unscheduled], ['clock', 'overview.time', s.seconds === null ? t('overview.noData') : t('overview.seconds', { n: Math.round(s.seconds) })]]
        .map(([icon, label, value]) => <div className="stat" key={label}><dt><Icon name={icon} />{t(label)}</dt><dd>{value}</dd></div>)}
    </dl>
    <h3>{t('overview.trend')}</h3>
    {!s.weeks.length && <p><span>{t('overview.startTrend')}</span><button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {s.weeks.map((w) => <div className="stat" key={w.week}>
      <span>{t('overview.week', { week: w.week })}</span>
      <meter min="0" max="1" value={w.edited} aria-label={t('overview.editedIn', { week: w.week })} />
      <span>{percent(w.edited)}</span>
    </div>)}
  </>;
}
