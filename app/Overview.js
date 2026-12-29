'use client';
import { summary } from '../lib/stats';
const percent = (n) => n === null ? 'No data yet' : `${Math.round(n * 100)}%`;

export default function Overview({ messages, go }) {
  const s = summary(messages);
  return <>
    <dl>
      {[['Drafts pending', s.pending], ['Messages sent', s.sent], ['Reminders due', s.due], ['Saved messages opened', percent(s.openRate)],
        ['Average time to save or open', s.seconds === null ? 'No data yet' : `${Math.round(s.seconds)} seconds`]]
        .map(([label, value]) => <div className="stat" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <h3>How much you edit AI drafts, by week</h3>
    {!s.weeks.length && <p>Save a message to start the trend. <button onClick={() => go('Compose')}>Go to Compose</button></p>}
    {s.weeks.map((w) => <div className="stat" key={w.week}>
      <span>Week of {w.week}</span>
      <meter min="0" max="1" value={w.edited} aria-label={`Edited in week of ${w.week}`} />
      <span>{percent(w.edited)}</span>
    </div>)}
  </>;
}
