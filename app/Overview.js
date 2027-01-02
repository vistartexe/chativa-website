'use client';
import { summary } from '../lib/stats';
import { formatDateTime } from '../lib/date';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

// A number with its label. With onClick the whole card is a button.
function Card({ icon, label, value, note, alert, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return <Tag className={alert ? 'stat-card is-alert' : 'stat-card'} {...(onClick && { type: 'button', onClick })}>
    <span className="stat-card-label"><Icon name={icon} />{label}</span>
    <span className="stat-card-value">{value}</span>
    {note && <span className="stat-card-note">{note}</span>}
  </Tag>;
}

export default function Overview({ messages, contacts, profiles, gateway, go, onShowStatus }) {
  const { t, lang } = usePrefs();
  const s = summary(messages);
  const percent = (n) => n === null ? t('overview.noData') : `${Math.round(n * 100)}%`;
  const total = messages.filter((m) => !m.imported).length;
  const ready = profiles.filter((p) => p.rules?.trim()).length;
  return <div className="overview">
    <h3>{t('overview.pipeline')}</h3>
    <div className="stat-grid">
      <Card icon="Drafts" label={t('overview.drafts')} value={s.draft} onClick={() => onShowStatus('draft')} />
      <Card icon="clock" label={t('status.scheduled')} value={s.scheduled} onClick={() => onShowStatus('scheduled')}
        note={s.nextScheduledAt ? t('overview.next', { time: formatDateTime(s.nextScheduledAt, lang) }) : t('overview.noneScheduled')} />
      <Card icon="send" label={t('status.sent')} value={s.sent} onClick={() => onShowStatus('sent')} />
      <Card icon="info" label={t('status.unscheduled')} value={s.unscheduled} onClick={() => onShowStatus('unscheduled')}
        alert={s.unscheduled > 0} note={s.unscheduled > 0 && t('overview.needsAttention')} />
    </div>
    <h3>{t('overview.delivery')}</h3>
    <div className="stat-grid">
      <Card icon="external" label={t('overview.deliveryRate')} value={percent(s.deliveryRate)} note={total > 0 && t('overview.sentOf', { sent: s.sent, total })} />
      <Card icon="Contacts" label={t('overview.batches')} value={s.batchCount} />
      <Card icon="clock" label={t('overview.time')} value={s.seconds === null ? t('overview.noData') : t('overview.seconds', { n: Math.round(s.seconds) })} />
      <Card icon="send" label={t('overview.gateway')} value={<><span className={`stat-dot is-${gateway}`} aria-hidden="true" />{t(`overview.gateway.${gateway}`)}</>} />
    </div>
    <h3>{t('overview.workspace')}</h3>
    <div className="stat-grid is-three">
      <Card icon="Contacts" label={t('overview.contacts')} value={contacts.length} onClick={() => go('Contacts')} />
      <Card icon="Style Profiles" label={t('overview.profilesReady')} value={`${ready} / ${profiles.length}`} onClick={() => go('Style Profiles')} />
      <Card icon="Training Data" label={t('overview.training')} value={s.trainingCount} note={t('overview.imported', { n: s.importedCount })} onClick={() => go('Training Data')} />
    </div>
    <h3>{t('overview.trend')}</h3>
    {!s.weeks.length && <p><span>{t('overview.startTrend')}</span><button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {s.weeks.map((w) => <div className="stat" key={w.week}>
      <span>{t('overview.week', { week: w.week })}</span>
      <meter min="0" max="1" value={w.edited} aria-label={t('overview.editedIn', { week: w.week })} />
      <span>{percent(w.edited)}</span>
    </div>)}
  </div>;
}
