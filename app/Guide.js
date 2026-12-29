'use client';
import { usePrefs } from './PrefsProvider';
const steps = [['Settings'], ['Contacts', 'Style Profiles', 'Training Data'], ['Compose'], ['Compose', 'Drafts'], ['Drafts', 'Style Profiles']];
export default function Guide({ go }) {
  const { t } = usePrefs();
  return <>
    <h3 className="guide-what-title">{t('guide.what')}</h3>
    <p className="guide-intro">{t('guide.intro')}</p>
    <ol className="steps">
      {steps.map((pages, i) => <li className="step-card" key={i}>
        <h3>{t(`guide.${i + 1}.title`)}</h3>
        <p>{t(`guide.${i + 1}.text`)}</p>
        <div className="row">{pages.map((p) => <button key={p} onClick={() => go(p)}>{t('common.goTo', { page: t(`page.${p}`) })}</button>)}</div>
      </li>)}
    </ol>
    <h3 className="guide-notes-title">{t('guide.notes')}</h3>
    <ul className="guide-notes-list">{[1, 2, 3].map((n) => <li key={n}>{t(`guide.note${n}`)}</li>)}</ul>
  </>;
}
