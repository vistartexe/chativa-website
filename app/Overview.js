'use client';
import { summary } from '../lib/stats';
import { formatDateTime } from '../lib/date';
import { formatContact } from '../lib/wa';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

// A number with its label. With onClick the whole card is a button.
function Card({ icon, label, value, note, alert, tone, children, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return <Tag className={`stat-card${alert ? ' is-alert' : ''}${tone ? ` accent is-${tone}` : ''}`} {...(onClick && { type: 'button', onClick })}>
    <span className="stat-card-label"><Icon name={icon} />{label}</span>
    <span className="stat-card-value">{value}</span>
    {note && <span className="stat-card-note">{note}</span>}
    {children}
  </Tag>;
}

export default function Overview({ messages, contacts, profiles, gateway, onRefresh, go, onShowStatus }) {
  const { t, lang } = usePrefs();
  const s = summary(messages, contacts, profiles);
  const none = t('overview.noData');
  const percent = (n) => n === null ? none : `${Math.round(n * 100)}%`;
  const round = (n) => n === null ? none : Math.round(n);
  const peak = Math.max(1, ...s.dailyActivity.flatMap((d) => [d.created, d.sent]));
  const weekday = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(lang, { weekday: 'short' });
  const name = (phone) => formatContact(contacts.find((c) => c.phone_e164 === phone)?.display_name, phone);
  let turned = 0;
  return <div className="overview">
    <div className="ov-grid is-hero">
      <Card icon="external" label={t('overview.deliveryRate')} value={percent(s.deliveryRate)} note={`${t('overview.sentOf', { sent: s.sent, total: s.total })} · ${t('overview.sentWeek', { n: s.sentLast7d })}`}>
        <progress max="1" value={s.deliveryRate || 0} aria-label={t('overview.deliveryRate')} />
      </Card>
      <Card icon="clock" label={t('overview.nextDispatch')} value={s.next ? formatDateTime(s.next.scheduled_at, lang) : t('overview.noneScheduled')}
        note={s.next && name(s.next.phone_e164)} onClick={() => onShowStatus('scheduled')} />
      <Card icon="send" label={t('overview.gateway')} value={<><span className={`stat-dot is-${gateway}`} aria-hidden="true" />{t(`overview.gateway.${gateway}`)}</>}>
        <button type="button" className="inline-action" onClick={onRefresh}>{t('overview.refresh')}</button>
      </Card>
    </div>
    <div className="stat-grid">
      {[['draft', 'Drafts', 'overview.drafts'], ['scheduled', 'clock', 'status.scheduled'], ['sent', 'send', 'status.sent'], ['unscheduled', 'info', 'status.unscheduled']].map(([status, icon, label]) =>
        <Card key={status} tone={status} icon={icon} label={t(label)} value={s[status]} alert={status === 'unscheduled' && s[status] > 0} onClick={() => onShowStatus(status)} />)}
    </div>
    <div className="ov-grid">
      <section className="ov-panel">
        <h3>{t('overview.pipeline')}</h3>
        <div className="ov-donut">
          <svg viewBox="0 0 42 42" role="img" aria-label={t('overview.pipeline')}>
            <circle className="ov-track" cx="21" cy="21" r="15.9155" />
            {s.statusBreakdown.map((x) => { const offset = 25 - turned; turned += x.share * 100;
              return x.count > 0 && <circle key={x.status} className={`is-${x.status}`} cx="21" cy="21" r="15.9155" strokeDasharray={`${x.share * 100} ${100 - x.share * 100}`} strokeDashoffset={offset} />; })}
            <text x="21" y="23.5" textAnchor="middle">{s.total}</text>
          </svg>
          <ul>{s.statusBreakdown.map((x) => <li key={x.status}><button type="button" className="inline-action" onClick={() => onShowStatus(x.status)}>
            <span className={`ov-key is-${x.status}`} />{t(`status.${x.status}`)}: {x.count} ({percent(x.share)})</button></li>)}</ul>
        </div>
      </section>
      <section className="ov-panel">
        <h3>{t('overview.activity')}</h3>
        <svg className="ov-bars" viewBox="0 0 280 110" role="img" aria-label={t('overview.activity')}>
          {[10, 50, 90].map((y) => <line key={y} x1="0" x2="280" y1={y} y2={y} />)}
          {s.dailyActivity.map((d, i) => <g key={d.date}>
            <title>{`${d.date} · ${t('overview.created')}: ${d.created} · ${t('status.sent')}: ${d.sent}`}</title>
            <rect x={i * 40} width="40" height="90" fill="transparent" />
            {['created', 'sent'].map((k, j) => <rect key={k} className={`is-${k}`} x={i * 40 + 8 + j * 13} y={90 - d[k] / peak * 80} width="11" height={d[k] / peak * 80} rx="2" />)}
            <text x={i * 40 + 20} y="105" textAnchor="middle">{weekday(d.date)}</text>
          </g>)}
        </svg>
        <p className="hint"><span className="ov-key is-created" />{t('overview.created')} <span className="ov-key is-sent" />{t('status.sent')}</p>
      </section>
      <section className="ov-panel">
        <h3>{t('overview.readiness')}</h3>
        {!s.profileBreakdown.length && <p className="hint">{none}</p>}
        {s.profileBreakdown.map((p) => <button type="button" className="ov-profile" key={p.id} onClick={() => go('Style Profiles')}>
          <span>{p.name}</span><span>{p.ready ? t('overview.ready') : t('overview.needs', { n: 10 - p.trainable })}</span>
          <progress max="1" value={p.progress} aria-label={p.name} />
        </button>)}
      </section>
      <div className="ov-grid is-tiles">
        <Card icon="Contacts" label={t('overview.contacts')} value={contacts.length} onClick={() => go('Contacts')} />
        <Card icon="send" label={t('overview.reached')} value={s.uniqueRecipients} />
        <Card icon="Drafts" label={t('overview.batches')} value={s.batchCount} note={t('overview.mix', { avg: s.avgBatchSize === null ? 0 : s.avgBatchSize.toFixed(1), single: s.singleCount })} />
        <Card icon="Training Data" label={t('overview.coverage')} value={percent(s.trainingRate)} onClick={() => go('Training Data')} />
        <Card icon="clock" label={t('overview.time')} value={s.seconds === null ? none : t('overview.seconds', { n: Math.round(s.seconds) })} />
        <Card icon="Compose" label={t('overview.length')} value={round(s.avgChars)} />
      </div>
    </div>
  </div>;
}
