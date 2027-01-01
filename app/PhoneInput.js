'use client';
import { useState } from 'react';
import { countries, detectCountryFromE164, validatePhoneInputChunk, formatContact } from '../lib/wa';
import { usePrefs } from './PrefsProvider';

// A dial-code dropdown joined to the left of a phone number input.
// With `contacts`, saved contacts can also be picked into the field.
export default function PhoneInput({ country, onCountryChange, contacts, selected = [], onPick, onRemove, locked, ...input }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  const typed = String(input.value || '').trim();
  const taken = new Set(selected.map((c) => c.phone_e164));
  // An untouched field offers everyone; after that only the row's country, and nothing while a typed number is invalid.
  const matches = !contacts || input.disabled || !validatePhoneInputChunk(typed, country) ? []
    : contacts.filter((c) => !taken.has(c.phone_e164) && ((!typed && !selected.length) || detectCountryFromE164(c.phone_e164) === country));
  const field = <input inputMode="tel" {...input} placeholder={selected.length ? '' : input.placeholder}
    onKeyDown={(e) => { if (e.key === 'Backspace' && selected.length && !e.currentTarget.selectionStart && !e.currentTarget.selectionEnd) { e.preventDefault(); onRemove(selected.at(-1).phone_e164); } }} />;
  return <div className="phone-input"
    onBlur={(e) => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
    <select aria-label={t('common.countryCode')} value={country} disabled={locked} onChange={(e) => onCountryChange(e.target.value)}>
      {Object.entries(countries).map(([code, dial]) => <option key={code} value={code}>{code} +{dial}</option>)}
    </select>
    {!contacts ? field : <div className="phone-token-input" onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>
      {selected.map((c) => <span className="phone-contact-token" key={c.phone_e164}>
        {formatContact(c.display_name, c.phone_e164)}
        <button type="button" disabled={input.disabled} aria-label={t('compose.removeContact', { name: c.display_name || c.phone_e164 })}
          onClick={() => onRemove(c.phone_e164)}>×</button>
      </span>)}
      {field}
    </div>}
    {open && matches.length > 0 && <ul className="phone-picker-popover">
      {matches.map((c) => <li key={c.phone_e164}>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onPick(c); setOpen(true); }}>
          {formatContact(c.display_name, c.phone_e164)}
        </button>
      </li>)}
    </ul>}
  </div>;
}
