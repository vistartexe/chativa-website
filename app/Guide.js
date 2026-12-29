const steps = [
  ['Set your defaults', 'Pick your country code (Indonesia is +62), language and tone.', ['Settings']],
  ['Add context (optional)', 'Save frequent contacts. To import past WhatsApp .txt chats, first add a style profile, then import into it from Training Data.', ['Contacts', 'Style Profiles', 'Training Data']],
  ['Write a message', 'Enter a phone number, say what you want to tell them, paste the message you’re replying to if there is one, then select “Write 3 options”.', ['Compose']],
  ['Review and send', 'Edit the green bubble if needed. Select “Open in WhatsApp” or scan the QR code, or “Save draft” for later.', ['Compose', 'Drafts']],
  ['Track and improve', 'Mark sent messages as sent. The AI learns from messages marked ready, sent or archived with “Use for training” on. A style profile gets its rules after 10 of them.', ['Drafts', 'Style Profiles']],
];
export default function Guide({ go }) {
  return <>
    <h3>What is Chativa?</h3>
    <p>Chativa writes WhatsApp messages that match your personal tone by learning from your past approved chats. It creates ready-to-use <code>wa.me</code> links and QR codes. You always review and press Send yourself in WhatsApp.</p>
    <ol className="steps">
      {steps.map(([title, text, pages]) => <li className="step-card" key={title}>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="row">{pages.map((p) => <button key={p} onClick={() => go(p)}>Go to {p}</button>)}</div>
      </li>)}
    </ol>
    <h3>Notes for testers</h3>
    <ul>
      <li>“Open in WhatsApp” only fills in the chat box. You still tap Send inside WhatsApp.</li>
      <li>Messages over about 1,800 encoded characters switch to “Copy text and open chat”, so nothing gets cut off.</li>
      <li>Use made-up data on the Gemini free tier, and turn off “Use for training” for sensitive messages.</li>
    </ul>
  </>;
}
