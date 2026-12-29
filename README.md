# Chativa
1. In Supabase, run `supabase/schema.sql` in the SQL editor.
2. Authentication settings: turn OFF "Allow new users to sign up", then add testers under Users.
3. Copy `.env.example` to `.env.local` and add your keys.
4. `npm install`, `npm test`, `npm run dev`.

Then run `supabase/step2.sql` once (Contacts and Settings need it).

Use made-up data on the Gemini free tier.

Built: login, compose, QR codes, drafts, recent-message history per number.
Not yet: Overview, Batch, Style Profiles, Training Data import/export, Reminders, similarity search.
Uses plain CSS instead of Tailwind.
