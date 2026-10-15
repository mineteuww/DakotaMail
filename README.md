# DakotaMail

Permanent email addresses in seconds, powered by the [DuckMail](https://duckmail.sbs) API.

- **Permanent mailboxes** — created with `expiresIn: 0`, so they never expire on DuckMail
- **Your own password** — you choose it at creation (no auto-generated passwords)
- **Multiple inboxes** — create as many as you want, switch between them in the sidebar
- **Custom names** — label each inbox (e.g. "Steam signups") so you can tell them apart
- **Everything stays** — accounts, tokens and names are saved in your browser; leave and come back and it's all still there
- **Inbox** — live auto-refresh (every 3s while the tab is open), unread badges, search, pagination
- **Verification codes** — detected automatically in messages with a one-click copy button
- **Extras** — copy address/password, HTML message viewer (sandboxed), attachments download, raw source view, delete message, delete mailbox, dark/light theme, mobile-friendly swipe animations

---

## Deploy on Vercel (recommended)

The site is 100% static HTML/CSS/JS plus **one serverless function** (`api/[...path].js`) that proxies requests to `https://api.duckmail.sbs` (avoids browser CORS). No build step, no dependencies, no environment variables.

### Option A — Vercel dashboard (easiest)

1. Unzip `dakotamail.zip` anywhere.
2. Go to [vercel.com/new](https://vercel.com/new) and log in.
3. Click **"Upload" / "Deploy New"** (or "Import" → "Upload from computer").
4. Drag the unzipped `dakotamail` **folder** (the one containing `index.html`) into the upload area.
5. Keep the default framework preset (**"Other"**) — do **not** change anything.
6. Click **Deploy**. Done — you get a URL like `dakotamail-xxxx.vercel.app`.

### Option B — Vercel CLI

```bash
unzip dakotamail.zip && cd dakotamail
npx vercel login          # first time only
npx vercel --prod         # deploys to production
```

### Optional: custom domain

In your Vercel project → **Settings → Domains** → add your domain and follow the DNS instructions.

---

## Run locally (optional)

Any static server works, but the `/api` proxy needs a Node-like runtime. Easiest local check:

```bash
npx vercel dev            # serves the site + the proxy on http://localhost:3000
```

(Plain `npx serve .` shows the pages, but API calls will fail because `/api/*` won't exist.)

---

## How it works

| Page | What it does |
|---|---|
| `index.html` | Create a new permanent mailbox (inbox name, username, domain, password) |
| `login.html` | Sign in with an existing address + password (works on any device) |
| `inbox.html` | Mailbox: list, viewer, code copy, account switcher, settings |
| `api/mail.js` | Vercel function forwarding `/api/mail?path=<path>` → `https://api.duckmail.sbs/<path>` |
| `api/[...path].js` | Compatibility route so direct links like `/api/domains` also work |

Flow: `POST /accounts` (with `expiresIn: 0`) → `POST /token` → session saved in `localStorage` → `GET /messages` polled every 3 seconds while the tab is visible.

---

## Good to know

- **Permanent ≠ message archive.** With `expiresIn: 0` the mailbox itself never expires and keeps receiving mail. How long DuckMail *stores* received messages is controlled by their backend — save anything important promptly.
- **Local storage.** Your inbox list lives in your browser's `localStorage` (`dakotamail.accounts`). Clearing site data removes the saved logins (the mailboxes on DuckMail are untouched — just sign in again).
- **Privacy.** Everything talks directly to DuckMail through the proxy; there is no database and no accounts system on DakotaMail itself.
- **Domains.** The domain list is fetched live from DuckMail (`GET /domains`), so it always matches what's currently available.
- **Rate limits.** DuckMail allows very generous rates, but the app polls at a calm 3s interval and backs off on errors.
- **Receive-only.** DuckMail is a receive-only service — DakotaMail can't send mail.
