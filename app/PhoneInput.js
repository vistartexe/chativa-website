'use client';
import { countries } from '../lib/wa';
import { usePrefs } from './PrefsProvider';

// A dial-code dropdown joined to the left of a phone number input.
export default function PhoneInput({ country, onCountryChange, ...input }) {
  const { t } = usePrefs();
  return <div className="phone-input">
    <select aria-label={t('common.countryCode')} value={country} onChange={(e) => onCountryChange(e.target.value)}>
      {Object.entries(countries).map(([code, dial]) => <option key={code} value={code}>{code} +{dial}</option>)}
    </select>
    <input inputMode="tel" {...input} />
  </div>;
}
