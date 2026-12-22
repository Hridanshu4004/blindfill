// BlindFill API. Testnet. Profile values pass through here only on save (user -> T3 enclave)
// and are never logged, stored, or sent to the LLM.
import express from "express";
import { randomUUID, createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  T3nClient, setEnvironment, loadWasmComponent, resolveTrustAnchor, createEmailOtpAuthInput,
  fanOutGrant, createDefaultHandlers, getNodeUrl, type BoundGrant, type RemoveTarget,
} from "@terminal3/t3n-sdk";
import { fetchForm, prefilledLink } from "./formParser.js";
import { mapFields } from "./mapper.js";
import { agentInvoke, contractVersion } from "./t3.js";

setEnvironment("testnet");
const CONTRACT = process.env.BF_CONTRACT_NAME!;
const AGENT_DID = process.env.AGENT_DID!;
const EVENTS = process.env.EVENTS_FILE ?? "events.jsonl";

// ---- analytics: hashed DID, no PII ----
const hashDid = (did: string) => createHash("sha256").update(`blindfill:${did}`).digest("hex").slice(0, 16);
function logEvent(did: string, type: string, meta: Record<string, string | number | boolean> = {}) {
  appendFileSync(EVENTS, JSON.stringify({ did_hash: hashDid(did), type, ts: Date.now(), meta }) + "\n");
}

// ---- sessions (in memory; one T3 client per signed-in user) ----
type Pending = { resolve: (code: string) => void; done: Promise<string> };
const pending = new Map<string, Pending>();
const sessions = new Map<string, { client: T3nClient; did: string }>();
const wasm = loadWasmComponent();
const anchor = resolveTrustAnchor("testnet");

function session(req: express.Request) {
  const s = sessions.get(String(req.header("x-session") ?? ""));
  if (!s) throw Object.assign(new Error("not signed in"), { status: 401 });
  return s;
}

// ---- sign-in abuse limits: each start emails an OTP and opens a T3 session ----
// In memory, per instance. Emails are kept only as hashes.
const START_WINDOW = 15 * 60_000, STARTS_PER_EMAIL = 3, STARTS_PER_MINUTE = 20, MAX_PENDING = 200;
const startsByEmail = new Map<string, number[]>();
let recentStarts: number[] = [];
function allowStart(email: string): boolean {
  const now = Date.now();
  recentStarts = recentStarts.filter((t) => now - t < 60_000);
  const key = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  const hits = (startsByEmail.get(key) ?? []).filter((t) => now - t < START_WINDOW);
  if (hits.length >= STARTS_PER_EMAIL || recentStarts.length >= STARTS_PER_MINUTE || pending.size >= MAX_PENDING) return false;
  hits.push(now);
  recentStarts.push(now);
  startsByEmail.set(key, hits);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, hits] of startsByEmail) if (hits.every((t) => now - t >= START_WINDOW)) startsByEmail.delete(k);
}, START_WINDOW).unref();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

const AGENT_FUNCTIONS = ["save-profile", "profile-keys", "fill-form"];

function publicError(e: any): { status: number; error: string } {
  if (e instanceof z.ZodError) {
    // Issue paths and messages only: zod does not include input values in them.
    const issues = e.issues.slice(0, 3).map((i) => `${i.path.join(".") || "request"}: ${i.message}`);
    return { status: 400, error: `Invalid input. ${issues.join("; ")}` };
  }
  const raw = String(e?.reason ?? e?.message ?? "error");
  if (/InsufficientCredit|OutOfCredit/i.test(raw)) {
    return { status: 503, error: "BlindFill is temporarily out of testnet credits. Please try again later." };
  }
  if (/DelegatedCallerNotAllowed|only the user can do this|not authorized|delegat/i.test(raw)) {
    return { status: 403, error: "Please allow BlindFill access first, then try again." };
  }
  const safe = raw.replace(/\baccount=[0-9a-f]+/gi, "account=[hidden]").replace(/did:t3n:[0-9a-f]+/gi, "did:t3n:[hidden]");
  return { status: e?.status ?? (e?.reason ? 502 : 400), error: safe };
}

const route = (fn: (req: express.Request, res: express.Response) => Promise<unknown>) =>
  (req: express.Request, res: express.Response) =>
    fn(req, res).catch((e: any) => {
      // Error text from our code and the contract never contains profile values.
      const { status, error } = publicError(e);
      if (status >= 500) console.error("request failed:", status, String(e?.reason ?? e?.message ?? "error").replace(/did:t3n:[0-9a-f]+/gi, "did:t3n:[redacted]").replace(/\baccount=[0-9a-f]+/gi, "account=[redacted]"));
      res.status(status).json({ error });
    });

// 1. Email OTP sign-in → DID (read from the session, never constructed)
app.post("/api/auth/start", route(async (req, res) => {
  const { email } = z.object({ email: z.string().email().max(200) }).parse(req.body);
  if (!allowStart(email)) throw Object.assign(new Error("Too many sign-in attempts. Please wait a few minutes and try again."), { status: 429 });
  const id = randomUUID();
  let resolve!: (c: string) => void;
  const codeP = new Promise<string>((r) => (resolve = r));
  const client = new T3nClient({ trustAnchor: await anchor, wasmComponent: await wasm, handlers: createDefaultHandlers(getNodeUrl(), await anchor) });
  await client.handshake();
  const done = client.authenticate(createEmailOtpAuthInput({ email, getOtpCode: () => codeP }))
    .then((did) => { sessions.set(id, { client, did: did.value }); setTimeout(() => sessions.delete(id), 12 * 3600_000).unref(); logEvent(did.value, "signin"); return did.value; });
  done.catch(() => pending.delete(id));
  pending.set(id, { resolve, done });
  setTimeout(() => pending.delete(id), 10 * 60_000).unref(); // unfinished sign-ins expire
  res.json({ pendingId: id });
}));

app.post("/api/auth/verify", route(async (req, res) => {
  const { pendingId, code } = z.object({ pendingId: z.string().uuid(), code: z.string().regex(/^\d{4,8}$/) }).parse(req.body);
  const p = pending.get(pendingId);
  if (!p) throw Object.assign(new Error("unknown or expired sign-in"), { status: 404 });
  p.resolve(code);
  const did = await p.done;
  pending.delete(pendingId);
  res.json({ session: pendingId, did });
}));

// Sign-out ends the server session too (otherwise it stays valid for 12 h).
app.post("/api/auth/logout", (req, res) => {
  sessions.delete(String(req.header("x-session") ?? ""));
  res.json({ signedOut: true });
});

// 2. User grants the agent save-profile, profile-keys and fill-form (docs.google.com only) —
// 3. then seals their profile via the funded agent (new email-OTP users start with 0 T3 credits).
const ProfileSchema = z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.string().max(2000));

app.post("/api/profile", route(async (req, res) => {
  const s = session(req);
  const profile = ProfileSchema.parse(req.body);
  const out = await agentInvoke(CONTRACT, "save-profile", s.did, profile);
  logEvent(s.did, "profile_saved", { keys: Object.keys(profile).length });
  res.json(out);
}));

app.post("/api/delegation", route(async (req, res) => {
  const s = session(req);
  await s.client.updateMemberDelegation(fanOutGrant<BoundGrant>(
    { grantee: AGENT_DID, contract_id: CONTRACT, scopes: [], allowed_hosts: ["docs.google.com"] },
    AGENT_FUNCTIONS,
  ));
  logEvent(s.did, "delegation_granted");
  res.json({ granted: AGENT_FUNCTIONS, hosts: ["docs.google.com"] });
}));

app.delete("/api/delegation", route(async (req, res) => {
  const s = session(req);
  await s.client.removeMemberDelegationGrants([{ grantee: AGENT_DID, contract_id: CONTRACT } as RemoveTarget]);
  logEvent(s.did, "delegation_revoked");
  res.json({ revoked: true });
}));

// 4–5. Parse form, then map labels → key NAMES (agent reads names only, LLM sees names only)
app.post("/api/form/prepare", route(async (req, res) => {
  const s = session(req);
  const { url } = z.object({ url: z.string().url().max(500) }).parse(req.body);
  const form = await fetchForm(url);
  logEvent(s.did, "form_parsed", { fields: form.fields.length, needs_sign_in: form.needsSignIn });
  if (form.needsSignIn || form.fields.length === 0) return res.json({ form, mapping: null });
  const { keys } = (await agentInvoke(CONTRACT, "profile-keys", s.did, {})) as { keys: string[] };
  try {
    res.json({ form, mapping: await mapFields(form.fields, keys) });
  } catch (e) {
    // No LLM credentials or a refusal: the user answers every question themselves.
    console.warn("mapper unavailable:", (e as Error).message);
    res.json({ form, mapping: { mappings: [], unmapped: form.fields.map((f) => f.entry) }, mapperUnavailable: true });
  }
}));

// 6–7. Explicit approval → contract fills inside the TEE. Returns status only.
const FillSchema = z.object({
  approved: z.literal(true),
  form_id: z.string().regex(/^[A-Za-z0-9_-]{20,120}$/),
  page_count: z.number().int().min(1).max(50),
  answers: z.array(z.union([
    z.object({ entry: z.string().regex(/^entry\.\d+$/), key: z.string() }).strict(),
    z.object({ entry: z.string().regex(/^entry\.\d+$/), value: z.string().max(2000) }).strict(),
  ])).min(1).max(200),
});

app.post("/api/form/fill", route(async (req, res) => {
  const s = session(req);
  const { approved: _ok, ...input } = FillSchema.parse(req.body);
  const out = (await agentInvoke(CONTRACT, "fill-form", s.did, input)) as { status: string; fields_filled: number };
  logEvent(s.did, "form_fill", { status: out.status, fields: out.fields_filled });
  res.json({ status: out.status, fieldsFilled: out.fields_filled });
}));

// 8. Sign-in-required fallback: the link goes to the user's own browser only. Typed values only.
app.post("/api/form/prefill-link", route(async (req, res) => {
  const s = session(req);
  const { form_id, values } = z.object({
    form_id: z.string().regex(/^[A-Za-z0-9_-]{20,120}$/),
    values: z.record(z.string().regex(/^entry\.\d+$/), z.string().max(2000)),
  }).parse(req.body);
  logEvent(s.did, "prefill_link");
  res.json({ url: prefilledLink(form_id, values) });
}));

// 9. Public stats from real events only.
app.get("/api/stats", (_req, res) => {
  const rows = existsSync(EVENTS) ? readFileSync(EVENTS, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  const dids = (t?: string) => new Set(rows.filter((r) => !t || r.type === t).map((r) => r.did_hash));
  const fills = rows.filter((r) => r.type === "form_fill" && r.meta.status === "submitted");
  const perUser = new Map<string, number>();
  for (const f of fills) perUser.set(f.did_hash, (perUser.get(f.did_hash) ?? 0) + 1);
  res.json({
    network: "testnet",
    unique_dids: dids().size,
    signins: rows.filter((r) => r.type === "signin").length,
    profiles_completed: dids("profile_saved").size,
    forms_parsed: rows.filter((r) => r.type === "form_parsed").length,
    forms_submitted: fills.length,
    repeat_users: [...perUser.values()].filter((n) => n >= 2).length,
  });
});

// Last handler. Express's default one logs the error to stderr and echoes a stack trace, and
// body-parser errors carry the raw request body (profile values on /api/profile). Never log or echo them.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error("unhandled error:", status, err?.type ?? err?.name ?? "error");
  res.status(status).json({
    error: status === 413 ? "Request too large." : status < 500 ? "Invalid request." : "Something went wrong. Please try again.",
  });
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`BlindFill API on :${port} (testnet)`));
