'use client';
import { usePrefs } from './PrefsProvider';
export default function PageHeader({ page }) {
  const { t } = usePrefs();
  return <><h2>{t(`page.${page}`)}</h2><p className="page-note"><b>{t(`about.${page}.lead`)}</b> {t(`about.${page}.rest`)}</p></>;
}
