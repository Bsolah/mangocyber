const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");

loadEnv(path.join(root, ".env"));

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 4173);
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const WEBHOOK_URL = process.env.WEBHOOK_URL || "";
const ENQUIRY_TO = (process.env.ENQUIRY_TO || "hello@niyis.co.uk").trim();
const EMAIL_FROM = (
  process.env.EMAIL_FROM ||
  process.env.MAIL_FROM ||
  "Mango Cyber Solutions <onboarding@resend.dev>"
).trim();
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const SMTP_HOST = (process.env.SMTP_HOST || "").trim();
const CANONICAL_HOST = (process.env.CANONICAL_HOST || "www.mangocyber.co.uk")
  .replace(/^https?:\/\//, "")
  .replace(/\/$/, "")
  .toLowerCase();
const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(root, "data");
const enquiryFile = path.join(dataDir, "enquiries.jsonl");
const BODY_LIMIT = 16 * 1024;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_POSTS = 5;
const MAIL_REQUIRED =
  process.env.MAIL_REQUIRED === "1" ||
  process.env.MAIL_REQUIRED === "true" ||
  Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);

const routes = {
  "/": "/index.html",
  "/privacy": "/privacy.html",
  "/accessibility": "/accessibility.html",
  "/thanks": "/thanks.html",
};

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const staffBands = new Set(["under-10", "10-49", "50-249", "250-plus"]);
const supplyAnswers = new Set(["nhs", "public", "preparing", "no"]);
const hits = new Map();

if (WEBHOOK_URL && !WEBHOOK_URL.startsWith("https://")) {
  console.warn("WEBHOOK_URL ignored: it must start with https://");
}

if (RESEND_API_KEY) {
  console.log(`Enquiry emails via Resend to ${ENQUIRY_TO}`);
} else if (SMTP_HOST) {
  console.log(`Enquiry emails via SMTP to ${ENQUIRY_TO}`);
} else if (ENQUIRY_TO) {
  console.log(
    `Enquiry emails via FormSubmit to ${ENQUIRY_TO} (set RESEND_API_KEY for production delivery)`,
  );
} else {
  console.warn("ENQUIRY_TO is empty; enquiry emails will not be sent.");
}

fs.mkdirSync(dataDir, { recursive: true });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    let pathname = decodeURIComponent(url.pathname);

    if (shouldRedirectToCanonical(req)) {
      const target = new URL(req.url || "/", `https://${CANONICAL_HOST}`);
      res.writeHead(301, { Location: target.toString() });
      res.end();
      return;
    }

    if (pathname.length > 1 && pathname.endsWith("/")) {
      res.writeHead(301, { Location: pathname.slice(0, -1) });
      res.end();
      return;
    }

    if (req.method === "GET" && pathname === "/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET" && pathname === "/api/enquiries") {
      await listEnquiries(req, res);
      return;
    }

    if (req.method === "POST" && pathname === "/api/enquiry") {
      await receiveEnquiry(req, res);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      sendText(res, 405, "Method not allowed");
      return;
    }

    if (routes[pathname]) pathname = routes[pathname];
    const filePath = await resolvePublic(pathname);
    if (!filePath) {
      await sendNotFound(req, res);
      return;
    }
    await sendFile(req, res, filePath);
  } catch (error) {
    if (error instanceof URIError) {
      sendText(res, 400, "Bad request");
      return;
    }
    console.error("request failed");
    if (!res.headersSent) sendText(res, 500, "Something went wrong");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Mango Cyber site listening on http://${HOST}:${PORT}`);
});

async function receiveEnquiry(req, res) {
  if (!originAllowed(req)) {
    sendResult(req, res, 403, "This form can only be sent from the Mango Cyber website.");
    return;
  }

  const ip = clientIp(req);
  if (limited(ip)) {
    const retry = Math.ceil(WINDOW_MS / 1000);
    res.setHeader("Retry-After", String(retry));
    sendResult(req, res, 429, "Please wait a while before sending another message, or email hello@mangocyber.co.uk.");
    return;
  }

  let fields;
  try {
    fields = await readFields(req);
  } catch (error) {
    const status = error.status || 400;
    sendResult(req, res, status, error.message || "We could not read that message.");
    return;
  }

  if (fields.company_website) {
    sendResult(req, res, 200, "Thank you. We have your message and will reply by email.", true);
    return;
  }

  const name = clean(fields.name, 100);
  const email = clean(fields.email, 200);
  const organisation = clean(fields.organisation, 160);
  const staff = clean(fields.staff, 20);
  const supplies = clean(fields.supplies, 20);
  const message = clean(fields.message, 2000);
  const consent = clean(fields.consent, 10);
  const problems = [];

  if (name.length < 2) problems.push("Add your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push("Add a valid email address.");
  if (organisation.length < 2) problems.push("Add your organisation’s name.");
  if (!staffBands.has(staff)) problems.push("Choose a staff band.");
  if (!supplyAnswers.has(supplies)) problems.push("Tell us whether you supply the NHS or the public sector.");
  if (message.length < 10) problems.push("Add a few words so we know what you need.");
  if (consent !== "yes") problems.push("Confirm we can use these details to reply.");

  if (problems.length) {
    sendResult(req, res, 400, problems.join(" "));
    return;
  }

  const record = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    name,
    email,
    organisation,
    staff,
    supplies,
    message,
    ip,
  };

  await fs.promises.appendFile(enquiryFile, JSON.stringify(record) + "\n", { encoding: "utf8", mode: 0o600 });
  forward(record);

  const mail = await sendEnquiryEmail(record);
  if (!mail.ok) {
    console.error("enquiry email failed:", mail.error);
    if (MAIL_REQUIRED || isMailConfigured()) {
      sendResult(
        req,
        res,
        502,
        "We saved your message but could not email the team. Please write to hello@mangocyber.co.uk.",
      );
      return;
    }
  }

  sendResult(req, res, 200, "Thank you. We have your message and will reply by email.", true);
}

async function listEnquiries(req, res) {
  if (!ADMIN_TOKEN) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeEqual(token, ADMIN_TOKEN)) {
    sendJson(res, 401, { error: "Unauthorised" });
    return;
  }
  let text = "";
  try {
    text = await fs.promises.readFile(enquiryFile, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const records = text
    .split("\n")
    .filter(Boolean)
    .slice(-200)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  sendJson(res, 200, { enquiries: records });
}

function forward(record) {
  if (!WEBHOOK_URL.startsWith("https://")) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  fetch(WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(record),
    signal: controller.signal,
  })
    .catch(() => {
      console.error("webhook failed");
    })
    .finally(() => clearTimeout(timer));
}

function isMailConfigured() {
  // Resend or SMTP preferred. Without those, FormSubmit delivers to ENQUIRY_TO (activation email on first use).
  return Boolean(RESEND_API_KEY || SMTP_HOST || ENQUIRY_TO);
}

function enquiryEmailContent(record) {
  const subject = `Mango Cyber enquiry from ${record.organisation}`;
  const lines = [
    "New enquiry from mangocyber.co.uk",
    "",
    `Name: ${record.name}`,
    `Email: ${record.email}`,
    `Organisation: ${record.organisation}`,
    `Staff band: ${record.staff}`,
    `NHS / public sector: ${record.supplies}`,
    `Received: ${record.createdAt}`,
    `Enquiry id: ${record.id}`,
    "",
    "Message:",
    record.message,
    "",
    "Reply directly to the sender’s email address above.",
  ];
  const text = lines.join("\n");
  const html = `<!DOCTYPE html>
<html>
<body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #1c1410;">
  <p>New enquiry from <strong>mangocyber.co.uk</strong></p>
  <p>
    <strong>Name:</strong> ${escapeHtml(record.name)}<br>
    <strong>Email:</strong> <a href="mailto:${escapeHtml(record.email)}">${escapeHtml(record.email)}</a><br>
    <strong>Organisation:</strong> ${escapeHtml(record.organisation)}<br>
    <strong>Staff band:</strong> ${escapeHtml(record.staff)}<br>
    <strong>NHS / public sector:</strong> ${escapeHtml(record.supplies)}<br>
    <strong>Received:</strong> ${escapeHtml(record.createdAt)}<br>
    <strong>Enquiry id:</strong> ${escapeHtml(record.id)}
  </p>
  <p><strong>Message</strong></p>
  <p style="white-space: pre-wrap;">${escapeHtml(record.message)}</p>
  <p style="font-size: 13px; color: #555;">Reply directly to the sender’s email address.</p>
</body>
</html>`;
  return { subject, text, html };
}

async function sendEnquiryEmail(record) {
  if (!isMailConfigured()) {
    if (MAIL_REQUIRED) {
      return {
        ok: false,
        error: "Email is not configured. Set RESEND_API_KEY or SMTP_HOST on the server.",
      };
    }
    console.info("[mail:dev]", {
      to: ENQUIRY_TO,
      subject: enquiryEmailContent(record).subject,
      email: record.email,
    });
    return { ok: true, provider: "console" };
  }

  const content = enquiryEmailContent(record);
  try {
    if (RESEND_API_KEY) return await sendViaResend(record, content);
    if (SMTP_HOST) return await sendViaSmtp(record, content);
    return await sendViaFormSubmit(record, content);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to send email",
    };
  }
}

async function sendViaFormSubmit(record, content) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(ENQUIRY_TO)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        name: record.name,
        email: record.email,
        organisation: record.organisation,
        staff: record.staff,
        supplies: record.supplies,
        message: record.message,
        enquiry_id: record.id,
        received_at: record.createdAt,
        _subject: content.subject,
        _template: "table",
        _captcha: "false",
        _replyto: record.email,
      }),
      signal: controller.signal,
    });
    const body = await res.text().catch(() => "");
    let parsed = null;
    try {
      parsed = body ? JSON.parse(body) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      return {
        ok: false,
        error: `FormSubmit error ${res.status}${body ? `: ${body.slice(0, 300)}` : ""}`,
      };
    }
    // First-time destination addresses need a one-click activation email from FormSubmit.
    if (parsed && parsed.success === "false") {
      return {
        ok: false,
        error: parsed.message || "FormSubmit rejected the message.",
      };
    }
    return { ok: true, provider: "formsubmit" };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaResend(record, content) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [ENQUIRY_TO],
        reply_to: record.email,
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Resend error ${res.status}${body ? `: ${body.slice(0, 300)}` : ""}`,
      };
    }
    return { ok: true, provider: "resend" };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaSmtp(record, content) {
  let nodemailer;
  try {
    nodemailer = require("nodemailer");
  } catch {
    return {
      ok: false,
      error: "SMTP_HOST is set but nodemailer is not installed. Use RESEND_API_KEY, or npm install nodemailer.",
    };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === "1" ||
    process.env.SMTP_SECURE === "true" ||
    port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
  });

  await transporter.sendMail({
    from: EMAIL_FROM,
    to: ENQUIRY_TO,
    replyTo: record.email,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
  return { ok: true, provider: "smtp" };
}

function sendResult(req, res, status, message, ok) {
  if (wantsJson(req)) {
    sendJson(res, status, ok ? { ok: true, message } : { error: message });
    return;
  }
  if (status === 200 && ok) {
    res.writeHead(303, { Location: "/thanks" });
    res.end();
    return;
  }
  const safe = escapeHtml(message);
  sendHtml(
    res,
    status,
    pageShell(
      "Message not sent",
      `<main id="main" class="subhero"><div class="wrap narrow"><h1>Message not sent</h1><div class="prose"><p>${safe}</p><p><a href="/#book">Back to the form</a></p></div></div></main>`,
    ),
  );
}

async function sendFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const type = types[ext] || "application/octet-stream";
  const cache =
    ext === ".html" || ext === ".css" || ext === ".js"
      ? "no-cache"
      : ext === ".woff2"
        ? "public, max-age=604800"
        : "public, max-age=3600";
  const stat = await fs.promises.stat(filePath);
  res.writeHead(200, {
    ...baseHeaders(),
    "Content-Type": type,
    "Content-Length": stat.size,
    "Cache-Control": cache,
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

async function sendNotFound(req, res) {
  const acceptsHtml = (req.headers.accept || "").includes("text/html");
  if (!acceptsHtml) {
    sendText(res, 404, "Not found");
    return;
  }
  const filePath = path.join(publicDir, "404.html");
  const body = await fs.promises.readFile(filePath);
  res.writeHead(404, {
    ...baseHeaders(),
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "Content-Length": body.length,
  });
  res.end(req.method === "HEAD" ? undefined : body);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...baseHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, status, message) {
  res.writeHead(status, {
    ...baseHeaders(),
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(message);
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    ...baseHeaders(),
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(html);
}

function baseHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
  };
}

function pageShell(title, inner) {
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} | Mango Cyber Solutions</title>
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  ${inner}
</body>
</html>`;
}

async function resolvePublic(pathname) {
  const relative = pathname.replace(/^\/+/, "");
  const requested = path.resolve(publicDir, relative);
  if (requested !== publicDir && !requested.startsWith(publicDir + path.sep)) return null;
  let stat;
  try {
    stat = await fs.promises.stat(requested);
  } catch {
    return null;
  }
  const filePath = stat.isDirectory() ? path.join(requested, "index.html") : requested;
  let real;
  try {
    real = await fs.promises.realpath(filePath);
  } catch {
    return null;
  }
  if (real !== publicDir && !real.startsWith(publicDir + path.sep)) return null;
  return real;
}

function readFields(req) {
  return readBody(req).then((raw) => {
    const type = req.headers["content-type"] || "";
    if (type.includes("application/json")) {
      let parsed;
      try {
        parsed = JSON.parse(raw || "{}");
      } catch {
        const error = new Error("We could not read that message.");
        error.status = 400;
        throw error;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        const error = new Error("We could not read that message.");
        error.status = 400;
        throw error;
      }
      return parsed;
    }
    if (type.includes("application/x-www-form-urlencoded")) {
      return Object.fromEntries(new URLSearchParams(raw));
    }
    const error = new Error("Unsupported form type.");
    error.status = 415;
    throw error;
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const length = Number(req.headers["content-length"] || 0);
    if (length > BODY_LIMIT) {
      const error = new Error("That message is too long.");
      error.status = 413;
      reject(error);
      return;
    }
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        const error = new Error("That message is too long.");
        error.status = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => {
      const error = new Error("We could not read that message.");
      error.status = 400;
      reject(error);
    });
  });
}

function originAllowed(req) {
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (!host) return false;
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  if (req.headers.referer) {
    try {
      return new URL(req.headers.referer).host === host;
    } catch {
      return false;
    }
  }
  const site = req.headers["sec-fetch-site"];
  return !site || site === "same-origin" || site === "same-site" || site === "none";
}

function wantsJson(req) {
  const accept = req.headers.accept || "";
  const type = req.headers["content-type"] || "";
  return accept.includes("application/json") || type.includes("application/json");
}

function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.length) {
      return forwarded.split(",")[0].trim().slice(0, 80);
    }
  }
  return (req.socket.remoteAddress || "unknown").slice(0, 80);
}

function limited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_POSTS;
}

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shouldRedirectToCanonical(req) {
  if (process.env.CANONICAL_REDIRECT === "0") return false;
  const hostHeader = String(req.headers.host || "")
    .split(":")[0]
    .toLowerCase();
  if (!hostHeader || hostHeader === "localhost" || hostHeader === "127.0.0.1") {
    return false;
  }
  if (hostHeader.endsWith(".railway.app") || hostHeader.endsWith(".up.railway.app")) {
    return false;
  }
  return hostHeader !== CANONICAL_HOST;
}

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
