🌐 **Language:**

English | [Bahasa Indonesia](README-ID.md)

# Chativa - AI-Powered WhatsApp Drafting, Training & Automation Dashboard

**Chativa is a full-stack Next.js and Supabase web dashboard that drafts personalized WhatsApp messages with Google Gemini, learns your writing voice from style profiles and anonymized chat exports, manages contacts and CSV-based batch drafts, and supports direct or scheduled delivery through a companion Baileys WhatsApp gateway.**

---

## Per-user connections (read this first)

Each user connects their own services in **Settings → Account integrations**. Where older instructions below differ, follow this section.

1. Run `supabase/admin-schema.sql` in the platform Supabase project, and set `SUPABASE_SERVICE_ROLE_KEY` and `INTEGRATIONS_ENCRYPTION_KEY` on the server.
2. Each user runs `supabase/user-schema.sql` in their own empty Supabase project (it replaces `schema.sql` and `step2.sql` to `step10.sql`).
3. Each user saves their Supabase link and service key, and their Railway link and API key (the gateway's `WA_GATEWAY_KEY`). Links must be public `https://` addresses, so a `localhost` gateway needs a tunnel.
4. Each user creates a cron secret in Settings and adds the shown URL and `Authorization` header to a cron-job.org job that runs every minute.

`WA_GATEWAY_URL`, `WA_GATEWAY_KEY` and `CRON_SECRET` are no longer read by the web app.

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Getting Started (Local)](#getting-started-local)
- [Deployment & Automated Scheduling](#deployment--automated-scheduling)
- [Railway Authentication & Auth Folder Troubleshooting](#railway-authentication--auth-folder-troubleshooting)
- [Security Notes](#security-notes)

---

## Overview & Key Features

- **AI Message Drafting (3 Options):** Generates 3 WhatsApp-formatted reply options per prompt via `POST /api/generate` using Google Gemini (`gemini-3.5-flash-lite` by default), with configurable tone (`Friendly`, `Casual`, `Professional`, `Persuasive`), language (`Indonesian`, `English`), length (`Short`, `Medium`, `Long`), and emoji level (`A few`, `None`, `Many`).
- **Style Profiles & Automatic Rule Distillation:** Create named style profiles and distill up to 6 concise style rules via `POST /api/distill` once a profile has at least 10 sent or imported messages ticked **Use for training**, drawing from up to 30 recent examples. The **Approved messages** count on each profile is every `sent` or `imported` message in it. **Show messages** opens Drafts filtered to that profile (Contacts has the same button).
- **Semantic Similar-Message Search (`pgvector`):** Indexes up to 20 unembedded approved messages per generation using `models/gemini-embedding-2` (768 dimensions) and queries Supabase's `match_messages` RPC for the top 5 closest matches (boosting same-recipient history), automatically falling back to recent messages if embedding fails.
- **Chat Export Import & Privacy Anonymization:** Import Android/iOS WhatsApp `.txt` chat exports or blank-line-separated plain text (up to the latest 300 messages), mask other senders' names (`[name]`), emails (`[email]`), and phone numbers (`[number]`), and export approved non-imported data as `chativa-training.jsonl`.
- **Contacts & E.164 Phone Normalization:** Store contacts with tags, notes, and per-contact message history using `libphonenumber-js` across 7 built-in country dial codes (`ID +62`, `MY +60`, `SG +65`, `AU +61`, `IN +91`, `GB +44`, `US +1`).
- **Compose with Variables & CSV:** Add one **Phone numbers** field per country to mix country codes in one batch. Or turn on **Insert Variable** to type a recipient table (first row is the header, such as `phone,name,company`, then one row per person), and also **Upload CSV** to fill the table from a comma- or semicolon-delimited file. Up to 100 rows, with invalid/duplicate checks and a country-aware template download. Picking a style profile locks the tone to its default.
- **Drafts:** Filter by status (`draft`, `scheduled`, `sent`, `unscheduled`), contact/number, and style profile. Select a message bubble to edit it and to send, schedule, show a QR code, mark as sent or draft, or delete. Each recipient in a batch has its own style profile and training tick. Editing is locked while sending, and in a batch while any recipient is scheduled.
- **Multi-Mode Delivery & Scheduling:** Send manually via `wa.me` links and on-the-fly QR codes (switching to clipboard copy when URL-encoded text exceeds 1,800 characters), send directly through a Baileys gateway (`POST /api/whatsapp/send`, 1–4,096 characters with atomic row claiming to prevent duplicate sends), or schedule sends (`POST /api/schedule` with `+10m`, `+20m`, `+30m`, `+1h` presets or custom timestamps) processed by `/api/cron/send-scheduled`.
- **Anti-Spam Cooldown:** Direct and scheduled sends are spaced by a randomized 60–90 second pause. Presets move to the next free time and say by how much; a hand-picked time inside a pause is refused. A scheduled message more than 5 minutes late becomes `unscheduled` and is not sent.
- **Analytics & Bilingual UI:** Includes an Overview dashboard (message pipeline by status, delivery rate, batch campaigns, average compose time under 1 hour, gateway state, contacts, style-profile and training readiness, and an 8-week Levenshtein edit-ratio trend), a live Gateway Status indicator (`/api/whatsapp/status`), English/Indonesian UI switching, light/dark themes, and invite-only Supabase authentication enforced by `proxy.js`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework & UI | Next.js `^16.5.1` (App Router), React `^19.3.1`, plain CSS (`app/globals.css`) |
| Database & Auth | Supabase (`@supabase/supabase-js` `^2.120.0`, `@supabase/ssr` `^0.12.7`), PostgreSQL + `pgvector` |
| AI & Embeddings | Google Gemini API (`gemini-3.5-flash-lite` text generation, `models/gemini-embedding-2` 768-dim embeddings) |
| Messaging & Utilities | Companion Baileys HTTP gateway (`wa-gateway`), `libphonenumber-js` `^1.13.18`, `qrcode` `^1.5.4` |
| Testing | Vitest `^5.1.2` |
| Deployment & Scheduling | Vercel (web app & cron via `vercel.json`), Railway or Cloudflare Tunnel (persistent `wa-gateway`) |

---

## Project Structure

```text
chativa/
├── app/
│   ├── api/
│   │   ├── cron/send-scheduled/route.js  # Cron worker sending due scheduled messages (Bearer per-user secret)
│   │   ├── distill/route.js              # Distills up to 6 style rules from >= 10 approved messages
│   │   ├── generate/route.js             # Generates 3 WhatsApp draft options using Gemini + pgvector
│   │   ├── schedule/route.js             # Creates (POST) and cancels (DELETE) scheduled messages
│   │   ├── send/route.js                 # Legacy Meta WhatsApp Cloud API send route (unused by active UI)
│   │   └── whatsapp/
│   │       ├── send/route.js             # Active direct-send endpoint via Baileys gateway
│   │       └── status/route.js           # Checks Baileys gateway reachability and WhatsApp connection
│   ├── login/
│   │   ├── layout.js                     # Login route layout
│   │   └── page.js                       # Supabase email/password sign-in page (EN/ID + theme toggle)
│   ├── Contacts.js                       # Contact directory, tags, notes, and message history
│   ├── Direct.js                         # Direct send & schedule controls (+10m/+20m/+30m/+1h)
│   ├── GatewayStatus.js                  # Header status pill polling /api/whatsapp/status
│   ├── Guide.js                          # In-app 5-step onboarding guide
│   ├── Icons.js                          # Inline SVG icons and language flags
│   ├── Overview.js                       # Usage stats and 8-week AI edit-ratio trend
│   ├── PageHeader.js                     # Section header wrapper
│   ├── PhoneInput.js                     # Country-code selector + phone input component
│   ├── PrefsProvider.js                  # Client context for UI language, theme, and sidebar state
│   ├── Profiles.js                       # Style profile CRUD and rule distillation controls
│   ├── Settings.js                       # Theme, UI language, and default compose preferences
│   ├── ThemeButton.js                    # Light/dark theme switcher
│   ├── Training.js                       # WhatsApp .txt chat import, anonymizer, and JSONL export
│   ├── globals.css                       # Global styles and theme variables
│   ├── layout.js                         # Root HTML layout and pre-paint preference boot script
│   └── page.js                           # Main authenticated Chativa dashboard
├── lib/
│   ├── api-user.js                       # Authenticated Supabase cookie session helper for API routes
│   ├── batch.js                          # CSV parsing, template download, recipient checks, and {{placeholder}} filling
│   ├── chat.js                           # Android/iOS WhatsApp chat export parser and name anonymizer
│   ├── cooldown.js                       # 60–90s send spacing and free-slot search
│   ├── gateway.js                        # Baileys HTTP gateway client (/send and /health)
│   ├── notice.js                         # Colour and icon of each notification
│   ├── gemini.js                         # Gemini REST API wrapper and session helper
│   ├── i18n.js                           # English and Bahasa Indonesia UI translation dictionary
│   ├── outbox.js                         # Message insert/update, atomic claim, and gateway delivery
│   ├── prefs.js                          # localStorage preference keys and pre-paint boot script
│   ├── search.js                         # Gemini embedding batcher and pgvector similarity search
│   ├── server.js                         # Server-side Supabase SSR client factory
│   ├── stats.js                          # Levenshtein edit ratio, due checks, and overview metrics
│   ├── supabase-admin.js                 # Service-role Supabase client for cron worker (bypasses RLS)
│   ├── supabase.js                       # Browser-side Supabase SSR client factory
│   ├── wa.js                             # Country codes, E.164 normalization, wa.me link, PII masking
│   ├── whatsapp-api.js                   # Legacy Meta Cloud API client (kept alongside gateway.js)
│   └── *.test.js                         # Vitest unit tests for batch, chat, cooldown, drafts, gateway, i18n, proxy, stats, wa
├── public/
│   └── chativa.png                       # Brand logo served on the login page
├── supabase/
│   ├── schema.sql                        # Step 1: messages table and RLS policy
│   ├── step2.sql                         # Step 2: contacts, user_settings, triggers, message metadata
│   ├── step3.sql                         # Step 3: style_profiles table and relation
│   ├── step4.sql                         # Step 4: imported flag on messages
│   ├── step5.sql                         # Step 5: pgvector extension, 768-dim embedding, match_messages RPC
│   ├── step6.sql                         # Step 6: scheduled_at, wa_message_id, send_error, scheduled index
│   ├── step7.sql                         # Step 7: statuses reduced to draft, scheduled, sent
│   ├── step8.sql                         # Step 8: batch_id and batch_pos for multi-recipient drafts
│   ├── step9.sql                         # Step 9: unscheduled status, dispatched_at, send-time indexes
│   └── step10.sql                        # Step 10: template_text, variable_columns, variable_data
├── .env.example                          # Environment variable template
├── .gitignore                            # Ignores node_modules, .next, and .env* (except .env.example)
├── package.json                          # Scripts and dependencies
├── proxy.js                              # Next.js 16 route proxy enforcing Supabase auth redirects
└── vercel.json                           # Empty: cron-job.org runs the schedule
```

---

## Prerequisites

- **Node.js 20+** and **npm**
- **Supabase account** (free tier works, with `pgvector` support)
- **Google AI Studio account** for a Gemini API key
- **Companion `wa-gateway` (Baileys) Node.js service** *(Optional — required only for direct and scheduled sending; manual `wa.me` links and QR codes work without it)*
- **GitHub, Vercel, and Railway accounts** *(Optional — required for 24/7 cloud deployment and automated scheduling)*

---

## Environment Variables

### Variable Reference

| Variable | Required | Description |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL (`https://<project-ref>.supabase.co`). Safe for browser exposure. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase client publishable/anon key used in browser and SSR requests (enforced by RLS). |
| `GEMINI_API_KEY` | Yes | Google AI Studio API key used server-side for message generation, rule distillation, and embeddings. |
| `GEMINI_MODEL` | No | Gemini text generation model name. Defaults to `gemini-3.5-flash-lite` in `lib/gemini.js`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Prod | Supabase Secret / `service_role` key used by `lib/supabase-admin.js` so the cron worker can read/update scheduled messages across users (bypasses RLS). |

> **Note on legacy variables in source code:** `lib/whatsapp-api.js` and `app/api/send/route.js` still reference `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_API_VERSION` (default `v22.0`). The active UI (`app/Direct.js`), `/api/whatsapp/send`, `/api/schedule`, and `/api/cron/send-scheduled` all use `WA_GATEWAY_URL` and `WA_GATEWAY_KEY` instead—you do **not** need the Meta Cloud API variables unless you explicitly call `/api/send`.

### Step-by-Step: How to Get Every Variable

1. **Supabase keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)**
   - Open your project in the **Supabase Dashboard** and go to **Project Settings → API** (or **Settings → API Keys**).
   - Copy **Project URL** into `NEXT_PUBLIC_SUPABASE_URL`.
   - Copy the **Publishable key** (or legacy `anon` public key) into `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Copy the **Secret key** (`sb_secret_...`, or legacy `service_role` key) into `SUPABASE_SERVICE_ROLE_KEY`. Keep this server-only.

2. **Gemini API key (`GEMINI_API_KEY` & `GEMINI_MODEL`)**
   - Visit **Google AI Studio** (`aistudio.google.com`), click **Get API key**, and create a key for your project.
   - Paste it into `GEMINI_API_KEY`.
   - Leave `GEMINI_MODEL=gemini-3.5-flash-lite` (or set another compatible Gemini model name).

3. **Generate your own `WA_GATEWAY_KEY` and `CRON_SECRET`**
   - Neither key comes from a dashboard—generate two separate random 32-byte hex strings locally:

```bash
# macOS / Linux (run twice: once for WA_GATEWAY_KEY, once for CRON_SECRET)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# or:
openssl rand -hex 32

# Windows (PowerShell)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

   - Save both generated keys in a password manager before pasting them into `.env.local`, Railway, and Vercel.

4. **Set `WA_GATEWAY_URL`**
   - **Local testing:** `http://127.0.0.1:3001` (no `/send` and no trailing slash).
   - **Production on Vercel:** your public Railway domain (`https://your-gateway.up.railway.app`) or Cloudflare Tunnel HTTPS URL.

---

## Database Setup

1. Open the **Supabase Dashboard → SQL Editor** and run each migration script **once, in exact order**:
   1. `supabase/schema.sql` — creates `messages` and enables Row Level Security (RLS).
   2. `supabase/step2.sql` — creates `contacts` and `user_settings`, adds message timestamps/reminders, and attaches automatic contact-linking triggers.
   3. `supabase/step3.sql` — creates `style_profiles` and links `messages.style_profile_id`.
   4. `supabase/step4.sql` — adds the `imported` boolean column for chat exports.
   5. `supabase/step5.sql` — enables the `vector` (`pgvector`) extension, adds `embedding vector(768)`, auto-clears embeddings on edit, and creates `match_messages`.
   6. `supabase/step6.sql` — *(required for direct & scheduled sending)* adds `scheduled_at`, `wa_message_id`, `send_error`, extends allowed statuses (`scheduled`, `failed`), and adds the partial due-schedule index.
   7. `supabase/step7.sql` — reduces statuses to `draft`, `scheduled`, and `sent`.
   8. `supabase/step8.sql` — adds `batch_id` and `batch_pos` so multi-recipient saves show as one batch.
   9. `supabase/step9.sql` — allows the `unscheduled` status, adds `dispatched_at` for the send cooldown, and adds two indexes.
  10. `supabase/step10.sql` — *(required before deploying this version)* adds `template_text`, `variable_columns`, and `variable_data` so a draft's variable table can be edited later.

2. **Configure invite-only authentication:**
   - Go to **Authentication → Sign In / Providers** (or **Authentication → Settings**) and turn **OFF** *"Allow new users to sign up"*.
   - Go to **Authentication → Users → Add user** and create email/password accounts for yourself and any testers.

---

## Getting Started (Local)

1. **Install dependencies and create `.env.local`:**

```bash
# macOS / Linux
cp .env.example .env.local
npm install

# Windows (PowerShell)
Copy-Item .env.example .env.local
npm.cmd install
```

2. **Fill in `.env.local`** using the values collected in [Environment Variables](#environment-variables). For local direct sending, set `WA_GATEWAY_URL=http://127.0.0.1:3001` and match `WA_GATEWAY_KEY` to your local `wa-gateway/.env`.

3. **Run the unit test suite:**

```bash
# macOS / Linux
npm test

# Windows (PowerShell)
npm.cmd test
```

4. **Start the local Baileys gateway (`wa-gateway`) *(optional, for direct/scheduled sending)*:**
   - Open a separate terminal inside your `wa-gateway` directory and run:

```bash
# macOS / Linux & Windows (PowerShell)
node --env-file=.env server.js
```

   - Scan the terminal QR code from WhatsApp (**Linked devices → Link a device**), then verify `http://127.0.0.1:3001/health` returns `{"ok":true,"connected":true}`.

5. **Start Chativa locally:**

```bash
# macOS / Linux
npm run dev

# Windows (PowerShell)
npm.cmd run dev
```

   - Open `http://localhost:3000`. Signed-out requests redirect to `/login`; sign in with the tester account you created in Supabase.

6. **Trigger scheduled sends locally *(optional)*:**
   - Because Vercel Cron does not run on `localhost`, invoke the scheduler manually or via Windows Task Scheduler / cron:

```bash
# macOS / Linux
curl -X POST http://localhost:3000/api/cron/send-scheduled?uid=YOUR_USER_ID \
  -H "Authorization: Bearer YOUR_SECRET_FROM_SETTINGS"

# Windows (PowerShell)
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/cron/send-scheduled?uid=YOUR_USER_ID" `
  -Headers @{ Authorization = "Bearer YOUR_SECRET_FROM_SETTINGS" }
```

### Live-Run Verification Checklist (Use Sample Data)

- [ ] Visiting `/` while signed out redirects to `/login`.
- [ ] **Compose** generates 3 options and **Save draft** works; **Open in WhatsApp** works from **Drafts**.
- [ ] Editing a draft updates the `wa.me` link and QR code.
- [ ] A saved contact displays its message history, and **Settings** defaults apply to Compose.
- [ ] A style profile generates rules after 10 approved messages.
- [ ] Importing a WhatsApp `.txt` chat shows masked names (`[name]`) in the preview.
- [ ] **Compose** with **Upload CSV** saves one validated draft per recipient.
- [ ] **Drafts** filters work together, and **Overview** counts match **Drafts**.
- [ ] After generating with a profile, `select count(embedding) from messages;` returns above `0`.
- [ ] A second Supabase tester account cannot see the first tester's data (RLS check).

---

## Deployment & Automated Scheduling

Because Vercel serverless functions shut down after each request, **Baileys cannot run inside Vercel**. Deploy Chativa to Vercel and host `wa-gateway` externally on **Railway** (recommended for 24/7 uptime) or expose your local PC temporarily via **Cloudflare Tunnel**.

### 1. Deploy `wa-gateway` on Railway (Always-On 24/7)

1. **Make `wa-gateway/server.js` cloud-ready:**
   - Read `PORT` (`Number(process.env.PORT) || 3001`) and `AUTH_DIR` (`process.env.AUTH_DIR || "./auth"`) from environment variables.
   - Pass `AUTH_DIR` to `useMultiFileAuthState(AUTH_DIR)` and listen on `"0.0.0.0"` instead of `"127.0.0.1"`.
   - Ensure `wa-gateway/package.json` includes `"start": "node server.js"`.

2. **Push `wa-gateway` to a private GitHub repo without secrets:**
   - Add a `.gitignore` inside `wa-gateway` before your first commit:

```gitignore
node_modules/
.env
auth/
```

   - Verify with `git status` that `.env`, `auth/`, and `node_modules/` are not tracked before pushing.

3. **Create the Railway service and attach a persistent Volume:**
   - In Railway, click **New Project → Deploy from GitHub Repo** and select your private `wa-gateway` repository.
   - Add a **Volume** to the service with Mount Path `/data` so your WhatsApp login survives redeploys.
   - Under the service's **Variables** tab, add:
     - `WA_GATEWAY_KEY` = your generated secret key
     - `AUTH_DIR` = `/data/auth`
     - `WA_PHONE_NUMBER` = *(optional, for pairing-code login)* digits-only WhatsApp number with country code (e.g., `6281234567890`)
   - Under **Settings → Networking → Public Networking**, click **Generate Domain** to get `https://your-gateway.up.railway.app`.
   - Verify `https://your-gateway.up.railway.app/health` responds with `{"ok":true,"connected":false}` before linking, and `{"ok":true,"connected":true}` after linking.

> **Alternative for quick local testing (Cloudflare Quick Tunnel):** Keep `wa-gateway` running locally and expose port `3001` with `cloudflared tunnel --url http://127.0.0.1:3001`. Paste the generated `https://*.trycloudflare.com` URL into Vercel's `WA_GATEWAY_URL`. Note that Quick Tunnel URLs change every time `cloudflared` restarts and only work while your computer is awake.

### 2. Deploy Chativa on Vercel (Config vs. Secret)

Import your Chativa repository into Vercel and add environment variables under **Project Settings → Environment Variables** using the following Vercel types:

| Variable | Vercel Type | Notes |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Config** | Public browser-visible URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Config** | Public client key protected by RLS. |
| `GEMINI_MODEL` | **Config** | Non-sensitive model string (`gemini-3.5-flash-lite`). |
| `GEMINI_API_KEY` | **Secret** | Private billing/quota key. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | Full admin DB access bypassing RLS. |

After saving or updating any variable, trigger **Deployments → `...` → Redeploy** so the live deployment loads the new values.

### 3. Automated Scheduling (Cron)

- `vercel.json` configures `0 0 * * *` (once daily at midnight UTC), which is the Vercel Hobby plan limit.
- **Scheduled messages need the cron to run every minute.** A message more than 5 minutes past its time is marked `unscheduled` instead of being sent, so the daily schedule alone will drop almost every scheduled message. Either upgrade to Vercel Pro and change `schedule` in `vercel.json` to `* * * * *`, or configure an external scheduler (such as `cron-job.org`; GitHub Actions schedules run at most every 5 minutes and are often late) to call `GET` or `POST` on `https://your-app.vercel.app/api/cron/send-scheduled` every minute with header:

```text
Authorization: Bearer <secret from Settings>
```

---

## Railway Authentication & Auth Folder Troubleshooting

### 1. Jumbled / Unscannable QR Code in Railway Logs

Railway's log viewer wraps lines and adds vertical spacing that distorts ASCII QR art from `qrcode-terminal`. Use either fix:

- **Option A — 8-character Pairing Code (Fastest):** Set `WA_PHONE_NUMBER` in Railway Variables (digits only with country code, no `+` or leading `0`), call `await sock.requestPairingCode(WA_PHONE_NUMBER)` when `qr` fires and `!state.creds.registered`, and enter the printed `XXXX-XXXX` code on your phone under **WhatsApp → Linked devices → Link a device → Link with phone number instead**.
- **Option B — Browser `/qr` Image Route:** Install `qrcode` in `wa-gateway`, store `latestQr` in memory, and serve an API-key-protected HTML page at `https://your-gateway.up.railway.app/qr?key=YOUR_WA_GATEWAY_KEY` that renders `await QRCode.toDataURL(latestQr)`.

### 2. `Error: Stream Errored (restart required)` / Status Code `515` After Pairing

When pairing finishes (`pairing configured successfully`), WhatsApp intentionally closes the temporary pairing socket with status `515` (`DisconnectReason.restartRequired`) so your server reconnects using the saved credentials. Ensure your `connection === "close"` handler reconnects automatically when `code !== DisconnectReason.loggedOut`:

```js
if (connection === "close") {
  isReady = false;
  const code = lastDisconnect?.error?.output?.statusCode;
  const msg = lastDisconnect?.error?.message || "";
  if (code === DisconnectReason.loggedOut) {
    console.log("Logged out on phone. Delete /data/auth and restart.");
  } else if (msg.includes("QR refs attempts ended")) {
    console.log("QR expired before scan. Restart the service when ready to link.");
  } else {
    const delay = code === DisconnectReason.restartRequired ? 500 : 3000;
    setTimeout(() => startWhatsApp(), delay);
  }
}
```

### 3. `QR refs attempts ended` / Status Code `408`

Baileys QR codes have both a timer and an attempt limit: the first QR lasts **60 seconds** and each replacement QR lasts **20 seconds** across ~6 refs (~2 minutes 40 seconds total). Once refs run out, Baileys closes with `408` (`QR refs attempts ended`).

- **Fix:** Open **WhatsApp → Linked devices → Link a device** on your phone *first*, then click **Deployments → `...` → Restart** in Railway so a fresh QR batch appears while your phone is ready.
- **Optional tuning:** Pass `qrTimeout: 120000` inside `makeWASocket({ auth: state, qrTimeout: 120000 })` for a longer scan window, and skip auto-reconnect on `QR refs attempts ended` (as shown above) so Railway does not loop `408` indefinitely.

### 4. One QR Code = One WhatsApp Account

Each QR code is single-use and binds to one Baileys socket and one `/data/auth` folder. Scanning the same QR from a second phone fails with *"Couldn't link device"* or *"QR code expired"*. To switch accounts, log out the old device and clear `/data/auth`; to run two accounts simultaneously, give each account its own socket and auth subdirectory (e.g., `/data/auth/account1` and `/data/auth/account2`) or deploy a second Railway service.

### 5. Restarting Railway vs. When to Delete `/data/auth`

- **Normal restarts & code pushes:** **Do NOT delete `/data/auth`.** Simply clicking **Restart** in Railway reloads your saved session from the `/data` Volume and reconnects automatically without asking for a QR code.
- **When you SHOULD delete `/data/auth`:**
  1. Switching to a different WhatsApp account.
  2. After logging out the linked device from your phone (`DisconnectReason.loggedOut` / `401`).
  3. If session files become corrupted and fail to reconnect.
- Always log out the old linked device on your phone (**WhatsApp → Linked devices → Log out**) before deleting `/data/auth`.

### 6. How to Delete `/data/auth` on Railway

Because `auth/` is ignored by Git and stored only on Railway's Volume, remove it using one of three methods:

- **Method 1 — Wipe Volume in Railway Dashboard (Fastest, if `/data` only stores `auth`):** Click your `/data` Volume card → **Settings → Wipe Volume** → confirm. Railway clears the volume and redeploys cleanly.
- **Method 2 — Railway CLI (Deletes only `/data/auth`):**
  1. Install and link the CLI: `npm install -g @railway/cli`, `railway login`, `railway link`.
  2. Run `railway volume browse /` and delete the `auth` directory.
  3. **If you get `No SSH keys found.` on Windows:** Run `ssh-keygen -t ed25519` (press Enter 3 times to accept defaults; install Windows **OpenSSH Client** under Optional Features if `ssh-keygen` is not recognized), then rerun `railway volume browse /` and `railway restart`.
- **Method 3 — No-SSH Temporary Start Command:**
  1. In Railway **Settings → Deploy → Start Command**, temporarily set `rm -rf /data/auth && node server.js` and deploy once.
  2. Confirm `/health` returns `{"ok":true,"connected":false}` and a fresh QR/pairing code appears in logs.
  3. **Immediately change Start Command back to `node server.js` (or clear the field) and redeploy BEFORE linking your new WhatsApp account.** Railway executes the Start Command on *every* restart—leaving `rm -rf /data/auth` in place will wipe your new WhatsApp session every time the container restarts.

### 7. Quick HTTP Status Codes (Chativa ↔ Gateway)

| HTTP Status | Likely Cause & Fix |
| :---: | :--- |
| `401` | `WA_GATEWAY_KEY` in Vercel/local `.env.local` does not match `WA_GATEWAY_KEY` on Railway. |
| `404` | `WA_GATEWAY_URL` ends with `/send` (causing `/send/send`). Remove `/send` and trailing slashes. |
| `502` | Gateway is offline, missing `https://`, or wrong Railway/tunnel URL. |
| `503` | Gateway is reachable, but WhatsApp is not linked yet (check `/health`), or gateway env vars are missing. |
| `504` | Gateway timed out (>15s). Check WhatsApp before retrying so you do not send duplicates. |

---

## Security Notes

- **Never commit secrets or WhatsApp sessions:** `.env*` (except `.env.example`), `node_modules/`, `.next/`, and your `wa-gateway` `auth/` folder must never be committed—even to private repositories, because Git history retains deleted files.
- **Keep server secrets off `NEXT_PUBLIC_`:** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may use the `NEXT_PUBLIC_` prefix. Keep `GEMINI_API_KEY`, `WA_GATEWAY_KEY`, `CRON_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` server-only and store them as **Secrets** in Vercel.
- **Protect `SUPABASE_SERVICE_ROLE_KEY`:** It bypasses Row Level Security (RLS) for background cron processing; never import `lib/supabase-admin.js` in client components.
- **Never paste raw QR strings into third-party websites:** Always render QR codes privately inside your own `wa-gateway` `/qr` route (protected by `WA_GATEWAY_KEY`) or use the built-in pairing code.
- **Keep sign-ups disabled in Supabase:** Chativa is designed for invite-only use; disable public self-registration in Supabase Auth and manage tester accounts manually.
- **Review training imports:** Chat imports automatically mask emails, phone numbers, and other senders' names, but review previews in **Training Data** before importing sensitive conversations.