# Chativa
## Setup
1. In the Supabase SQL editor, run once each, in order: `supabase/schema.sql`, `step2.sql`, `step3.sql`, `step4.sql`, `step5.sql`.
2. Authentication settings: turn OFF "Allow new users to sign up", then add testers under Users.
3. Copy `.env.example` to `.env.local` and add your keys.
4. `npm install`, `npm test`, `npm run dev`.

## Live-run checklist (made-up data only)
- [ ] Signed out, `/` goes to the login page.
- [ ] Compose writes 3 options; Save draft and Open in WhatsApp work.
- [ ] Editing a draft changes the link and QR code.
- [ ] A saved contact shows its message history, and Settings defaults apply.
- [ ] A style profile gets rules after 10 approved messages.
- [ ] A chat import shows hidden names in the preview.
- [ ] The Batch list makes one link per person.
- [ ] A reminder shows as due, and Overview counts match Drafts.
- [ ] After writing with a profile, `select count(embedding) from messages;` is above 0.
- [ ] A second tester sees none of the first tester's data.

## Notes
- Similar-message search uses the recipient's history (single number only) and the chosen style profile. If it fails, recent messages are used.
- Reminders only appear while the app is open.
- Uses plain CSS and JavaScript. No WhatsApp Cloud API.
