const notes = {
  Guide: ['How to use Chativa.', 'Follow these steps from setup to sending.'],
  Overview: ['Your workspace at a glance.', 'Track pending drafts, sent messages, due reminders, and how much less you need to edit AI drafts as Chativa learns your style.'],
  Compose: ['Write a new WhatsApp message.', 'Enter one or more phone numbers and your goal to generate 3 options. Chativa automatically references past approved chats for this contact or Style Profile.'],
  Batch: ['Send personalized messages to many people at once.', 'Type recipients or upload a CSV with merge fields like {{name}} and {{company}} to generate an individual message, WhatsApp link, and QR code for each person.'],
  Drafts: ['Review, edit, and track saved messages.', 'Any edit updates the WhatsApp link and QR code immediately. Mark messages as Sent after sending in WhatsApp, and toggle Use for training to control what the AI learns from.'],
  Contacts: ['Manage your recipients and their chat history.', 'Save names, normalized phone numbers, tags, and notes. Selecting or messaging a saved contact lets Chativa pull their past thread for better context.'],
  'Style Profiles': ['Create reusable writing voices (e.g., Sales Follow-up, Client Support).', 'Assign messages to a profile; once it has 10+ approved messages, distill its style rules so the AI consistently matches that voice.'],
  'Training Data': ['Control what the AI learns from.', 'Paste or import exported WhatsApp .txt chats (with anonymization), include or exclude individual messages from memory, or export curated pairs as .jsonl.'],
  Reminders: ['Never miss a follow-up.', 'View drafts scheduled for later and jump straight into WhatsApp when a reminder is due.'],
  Settings: ['Set your workspace defaults.', 'Choose your default country code for phone formatting, plus your preferred language, tone, length, and emoji level for new messages.'],
};
export default function PageHeader({ page }) {
  const [lead, rest] = notes[page];
  return <><h2>{page}</h2><p className="page-note"><b>{lead}</b> {rest}</p></>;
}
