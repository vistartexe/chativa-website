# Chativa
## How to use Chativa
1. Settings: pick your country code, language and tone.
2. Optional: add contacts, or add a style profile and import a chat in Training Data.
3. Compose: enter a number and your goal, then write 3 options.
4. Edit, then open in WhatsApp (you tap Send), show a QR code or save a draft.
5. Drafts: mark messages as sent. Approved messages with training on teach the AI.

The in-app Guide page covers the same steps.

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
- Uses plain CSS and JavaScript. Direct sending uses a local Baileys gateway.

## Direct and scheduled sending
Run `supabase/step6.sql`, then set the gateway (`WA_GATEWAY_URL`, `WA_GATEWAY_KEY`), cron and service role variables from `.env.example`.
`vercel.json` runs the worker once a day (the Hobby limit). For 10 to 60 minute schedules, either use Pro and set `* * * * *`, or have an external cron call `/api/cron/send-scheduled` every 1 to 5 minutes with `Authorization: Bearer <CRON_SECRET>`.

Start `wa-gateway` first (`node --env-file=.env server.js`). The gateway is on `127.0.0.1`, so sending and scheduling only work when Chativa runs on the same computer, not on Vercel. Locally, call the cron URL yourself (for example with Windows Task Scheduler).
