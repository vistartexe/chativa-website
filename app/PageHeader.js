'use client';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

const plain = ['Guide', 'Settings'];

export default function PageHeader({ page, action }) {
  const { t } = usePrefs();
  const title = t(`page.${page}`);
  if (plain.includes(page)) return <div className="page-head"><div className="page-title-row"><h2>{title}</h2></div></div>;
  return <div className="page-head"><div className="page-title-row">
    <h2>{title}</h2>
    <div className="info">
      <button type="button" className="info-trigger" aria-label={t('header.about', { page: title })} aria-describedby="page-info"
        onClick={(e) => e.currentTarget.focus()} onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}>
        <Icon name="info" />
      </button>
      <div className="popover info-popover" role="tooltip" id="page-info"><div>
        <p><b>{t(`about.${page}.lead`)}</b> {t(`about.${page}.rest`)}</p>
      </div></div>
    </div>
  </div>{action}</div>;
}
