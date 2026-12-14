# Mango Cyber Solutions

One-page site for a £199 Cyber Essentials readiness review, aimed at UK organisations of about 10 to 249 staff that supply the NHS or the public sector.

The public site is static HTML and CSS, with a small script for the menu and the enquiry form. A Node server delivers the pages and stores enquiries. Nothing here is an official Cyber Essentials assessment, and the site does not claim to be part of the NHS, the NCSC, or IASME.

- Site: [www.mangocyber.co.uk](https://www.mangocyber.co.uk)
- Email: hello@mangocyber.co.uk
- Founder: Bisola Adeniyi

## Run it locally

Node.js 18 or newer.

```bash
cd /Users/admin/Documents/mangocyber
node server/server.js
```

Open http://127.0.0.1:4173

Copy `.env.example` to `.env` if you want a different port, a token for reading enquiries, or a webhook. Do not commit `.env`.

## Live offer details

Payment and booking links:

- Pay £199: https://buy.stripe.com/7sYcN43I7b7E2Q91IWcs800
- Free 15-minute call: https://calendly.com/bisola-mangocyber/30min

Legal entity on the site: Mango Digital Solutions Ltd, trading as Mango Cyber Solutions, company number 16597065, ICO registration ZC304307, registered office Unit 6, Anglo Industrial Park, Fishponds Road, Wokingham, RG41 2AN, England (Companies House).

Written into the pages:

- Questionnaire: short questionnaire by email after booking
- Report turnaround: within five working days of the call
- Enquiry retention: 12 months after the last reply
- Hosting: Railway, enquiry records in the United States (US West)
- Accessibility: none known at last internal check (14 December 2026)
- Free intro call: 15 minutes; paid readiness review call: up to 45 minutes; one email follow-up included
- No analytics cookies
- DTAC notes refer to form version 2.0 (February 2026), question C3.1
- `public/.well-known/security.txt` expires on 13 December 2027
- Privacy notice dated 13 December 2026

Do not invent client testimonials. Add quotes only with permission.

## Logo and colours

Brand colours: ripe mango (`#F5B041`), white (`#FFFFFF`), brownish black (`#1C1410`).

The mark is a ripe mango with stem and leaf.

- `public/assets/mark.png` — primary mark used in the header and about section
- `public/favicon.svg` — simplified SVG favicon (mango mark)
- `public/assets/mark.svg` — SVG version for documents
- `public/assets/logo-lockup.svg` — mark and wordmark
- `public/assets/logo-mark.jpg` — square apple-touch / summary thumbnail
- `public/assets/og-card.jpg` — 1200×630 Open Graph / Twitter card

Fonts are Newsreader and Source Sans 3, self-hosted under the SIL Open Font License. See `public/fonts/NOTICE`.

## Enquiry form

`POST /api/enquiry` accepts JSON or a normal form post.

- Valid messages are appended to `data/enquiries.jsonl` (one JSON object per line). That file is git-ignored and contains personal data. Keep it on a private disk.
- A browser form without JavaScript is redirected to `/thanks`.
- The same IP address can send five messages in 15 minutes.
- A hidden field named `company_website` is a trap for bots. Leave it empty.
- Set `ADMIN_TOKEN` in `.env`, then read recent messages with:

```bash
curl -s -H "Authorization: Bearer YOUR_TOKEN" http://127.0.0.1:4173/api/enquiries
```

- Each valid enquiry is emailed to `ENQUIRY_TO` (default `hello@mangocyber.co.uk`) via Gmail API (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER`) or optionally Resend/SMTP. The form still saves to disk if email fails; on Railway it returns an error so the visitor knows to email you directly.
- Set `WEBHOOK_URL` to an `https://` address you control if you want a copy of each enquiry posted there as JSON. The site still saves the enquiry if that call fails.
- Set `TRUST_PROXY=1` only behind a proxy that overwrites `X-Forwarded-For`.
- Put the server behind HTTPS before anyone uses the form in production. Enquiry data is personal data.

`GET /health` returns `{ "ok": true }` for a simple uptime check.

## Pages

- `/` — the review
- `/privacy` — privacy notice
- `/accessibility` — accessibility statement
- `/thanks` — shown after a form post without JavaScript

## Deploy on Railway

Public URL: [https://www.mangocyber.co.uk](https://www.mangocyber.co.uk)

The Node server listens on `PORT` (Railway sets this) and `0.0.0.0` by default. Set these service variables in Railway:

| Variable | Value |
| --- | --- |
| `TRUST_PROXY` | `1` |
| `CANONICAL_HOST` | `www.mangocyber.co.uk` |
| `DATA_DIR` | `/data` |
| `ADMIN_TOKEN` | a long random secret |
| `ENQUIRY_TO` | `hello@mangocyber.co.uk` |
| `GMAIL_CLIENT_ID` | Google OAuth client id (same as CRM) |
| `GMAIL_CLIENT_SECRET` | Google OAuth client secret |
| `GMAIL_REFRESH_TOKEN` | Gmail refresh token with `gmail.send` |
| `GMAIL_SENDER` | `admin@niyis.co.uk` (must be a send-as address on that mailbox) |
| `WEBHOOK_URL` | optional HTTPS webhook for enquiries |

Mount a Railway volume at `/data` so enquiry JSONL survives redeploys.

Live Railway project: [mangocyber](https://railway.com/project/2c11105a-3046-418a-bf03-2eed47075ba8)  
Temporary Railway URL: [https://mangocyber-production.up.railway.app](https://mangocyber-production.up.railway.app)

Domains are already attached in Railway. At Namecheap (Advanced DNS), replace the parking page with:

### `www.mangocyber.co.uk` (primary)

| Type | Host | Value |
| --- | --- | --- |
| CNAME | `www` | `lefsmltc.up.railway.app` |
| TXT | `_railway-verify.www` | `railway-verify=90e47f9313a57cfc97bb15d52971fe16160cb7adde3de276ee19f0628c97f668` |

### Apex `mangocyber.co.uk` (redirects to www once live)

| Type | Host | Value |
| --- | --- | --- |
| CNAME / ALIAS | `@` | `fwdq47x2.up.railway.app` |
| TXT | `_railway-verify` | `railway-verify=ff607cc955ac1c057c538fadd962f0184b79ffd20cc6c93c2b25c7d9a82eca8f` |

If Namecheap will not CNAME the apex, use their ALIAS record, or a URL redirect from `mangocyber.co.uk` → `https://www.mangocyber.co.uk`. Remove any old `www` CNAME pointing at `parkingpage.namecheap.com`.

After DNS updates, check:

```bash
railway domain status www.mangocyber.co.uk --json
```

Local CLI: `~/.local/node_modules/.bin/railway`

## GitHub

Remote: https://github.com/Bsolah/mangocyber
