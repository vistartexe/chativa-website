# Chativa
1. In Supabase, run `supabase/schema.sql` in the SQL editor.
2. Authentication settings: turn OFF "Allow new users to sign up", then add testers under Users.
3. Copy `.env.example` to `.env.local` and add your keys.
4. `npm install`, `npm test`, `npm run dev`.

Then run `step2.sql`, `step3.sql` and `step4.sql` from `supabase/`, once each.

Use made-up data on the Gemini free tier.

Built: login, compose, QR codes, drafts, recent-message history per number.
Not yet: Overview, Batch, Reminders, similarity search.
Uses plain CSS instead of Tailwind.
