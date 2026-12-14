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

## Before you publish

Search the project for `[` to find every placeholder. Highlighted text on the page is a slot that still needs a real value. Do not put the site live with those slots still showing, and do not invent client comments.

The Pay and Book buttons currently scroll to the booking section. When the real links exist, point the buttons at them. The spots are marked in comments: `href: [Stripe payment link]` and `href: [Calendly link]`.

A UK company website should show the registered name, company number, and registered office. If you are a sole trader, replace `[Company number]` with a short note that you are a sole trader, and use your own name as the legal controller in the privacy notice.

### Placeholders

| Token | Where | Replace with |
| --- | --- | --- |
| `[VAT confirmation]` | Price, home page | “including VAT”, “plus VAT”, or “VAT is not charged” if you are not VAT registered |
| `[Stripe payment link]` | Home page, and button comments | The live Stripe payment link, then set the Pay button `href` |
| `[Calendly link]` | Home page, and button comments | The live booking link, then set the Book button `href` |
| `[Questionnaire delivery]` | How it works | How you ask the questions, for example a short email |
| `[Turnaround time]` | How it works | The time you will actually promise, for example five working days |
| `[Biography note]` | About | A sentence or two of relevant experience you want clients to know |
| `[Testimonial 1 quote]` | Clients | A real client’s words, used with their permission |
| `[Testimonial 1 name]` | Clients | That client’s name |
| `[Testimonial 1 role]` | Clients | Their role |
| `[Testimonial 1 organisation]` | Clients | Their organisation |
| `[Testimonial 2 quote]` | Clients | Same, second client |
| `[Testimonial 2 name]` | Clients | |
| `[Testimonial 2 role]` | Clients | |
| `[Testimonial 2 organisation]` | Clients | |
| `[Testimonial 3 quote]` | Clients | Same, third client |
| `[Testimonial 3 name]` | Clients | |
| `[Testimonial 3 role]` | Clients | |
| `[Testimonial 3 organisation]` | Clients | |
| `[Registered office address]` | Footer and privacy notice | The address you are required to publish |
| `[Company number]` | Footer | Companies House number, or a sole-trader note |
| `[ICO registration number]` | Footer and privacy notice | Your ICO registration number |
| `[Legal name of the controller]` | Privacy notice | The limited company name, or “Bisola Adeniyi trading as Mango Cyber Solutions” |
| `[Ask your adviser to confirm this wording if you want a formal privacy notice.]` | Privacy notice | Remove this once an adviser has confirmed the notice, or replace it with their approved text |
| `[Stripe privacy link]` | Privacy notice | Stripe’s privacy notice URL |
| `[Calendly privacy link]` | Privacy notice | Calendly’s privacy notice URL |
| `[Enquiry retention period]` | Privacy notice | How long you keep enquiries, for example “12 months after the last reply” |
| `Railway` | Privacy notice | The company that hosts the site |
| `[Say which country the enquiry records are stored in.]` | Privacy notice | The country where those records are kept |
| `[Known accessibility issues]` | Accessibility page | Any barrier you know about, or “None known” after a check |

### Decisions already written into the page

Change these if they are not the offer you want to make:

- The call lasts up to 45 minutes.
- One email follow-up is included.
- The review is based on what the client describes. It is not a technical test.
- The company name is styled as Mango Cyber Solutions.
- There are no analytics cookies. If you add any, update the privacy notice first, and add a cookie notice if the cookies are not essential.
- DTAC notes refer to form version 2.0 (February 2026), including question C3.1. Check [the current NHS England form](https://digital.nhs.uk/services/digital-technology-assessment-criteria-dtac) before you rely on a question number.
- `public/.well-known/security.txt` expires on 13 December 2027. Update that date when you review it.
- The privacy notice is dated 13 December 2026.

Client comments are empty on purpose. Publishing invented testimonials is misleading. The three cards are only a layout, ready for real quotes.

## Logo and colours

Brand colours: ripe mango (`#F5B041`), white (`#FFFFFF`), brownish black (`#1C1410`).

- `public/favicon.svg` — browser icon
- `public/assets/mark.svg` — mango mark for documents, on a light background
- `public/assets/logo-lockup.svg` — mark and wordmark
- `public/assets/logo-mark.jpg` — the same mark as a square image, for social previews
- The header uses an inline SVG: ripe mango fruit with a white leaf on the dark bar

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

Remote intended: `https://github.com/Bsolah/mangocyber` (create and push once GitHub CLI is authorised).
