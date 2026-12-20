# BlindFill — Project Context for Claude Code

## Mission
Build and launch **BlindFill**: an AI agent that fills Google Forms (placement drives, internships,
hackathons, club recruitments) from a student's private profile, where **the LLM never sees the
profile values**. Terminal 3 (T3N) stores the profile under the user's own DID and fills the values
inside a TEE contract.

Competition: Terminal 3 Build+Scale Agent Micro Grant (DoraHacks).
Deadline: **2026-12-24 15:59 UTC (21:29 IST)**. Plan to submit by 18:00 IST.
Judging: Traction 80% (T3 credits consumed across unique DIDs + our analytics), Visibility 20%.
Required: public repo + demo video.

## Originality and licensing (non-negotiable)
- The core of BlindFill is written fresh in this repo.
- If any code or ideas are reused from Sidekick.ai (github.com/heemankv/Sidekick.ai, GPL-3.0) or
  any other project: keep its license, keep attribution in `CREDITS.md`, and note it in the README.
  GPL-3.0 code means this repo is GPL-3.0.
- Never strip licenses, rewrite history or obscure where code came from.
- Never fabricate users, DIDs, credits, testimonials or metrics.

## Core flow (one excellent workflow; build this first)
1. User signs in with email OTP → T3N assigns `did:t3n:...`. Read it from the session (`did.value`);
   never construct it.
2. User fills profile once (name, roll no, branch, CGPA, 10th/12th %, phone, email, resume link,
   etc.) → stored with `tenant.maps.entrySet` in a private map. Readers = agent DID only.
3. User signs a scoped delegation (`client.updateMemberDelegation`) allowing the agent to run
   `fill_form` against `docs.google.com` only. User can revoke it.
4. User pastes a Google Form URL → backend fetches the public form HTML and parses fields
   (labels, types, options, `entry.<id>`), from `FB_PUBLIC_LOAD_DATA_`.
5. LLM (Claude, structured tool call) receives **only field labels + profile key NAMES**, returns
   mapping `{ "entry.123": "{{profile.cgpa}}" }` and a list of unmapped fields.
6. Review screen: user sees the mapping, answers unmapped fields, and approves explicitly.
7. T3 contract `fill_form` (WASM in TEE) uses `http-with-placeholders` to POST to the
   `formResponse` endpoint. It returns only `{ status, fieldsFilled }`.
8. Fallback for forms needing Google sign-in: return a prefilled link to the user only.
9. Log the event (no PII) → history page + public `/stats`.

## Stack
- Frontend: React + Vite + Tailwind. **No T3 SDK in the browser** (its WASM breaks in bundlers).
- Backend: Node (Express), TypeScript, `"type": "module"`, `@terminal3/t3n-sdk` runs here only.
- DB: Supabase/Postgres for `events(did_hash, type, ts, meta_no_pii)`.
- LLM: Claude, latest model, structured tool calling.
- Deploy: Vercel (frontend) + Render/Railway (backend).

## Terminal 3 rules
- Docs: https://docs.terminal3.io/ (index: /llms.txt). Read the docs and the installed type
  definitions in `node_modules/@terminal3/t3n-sdk` before using any method. Never guess an API.
- Known methods (verify first): `setEnvironment`, `loadWasmComponent`, `resolveTrustAnchor`,
  `new T3nClient({ trustAnchor, wasmComponent, handlers })`, `handshake`, `authenticate`,
  `tenant.maps.create/entrySet/entryGet`, `tenant.contracts.register/execute`,
  `updateMemberDelegation`, `createAgent(orgDid, name, { initialCredits })`, `fundAgent`,
  `getActivityLog`, `getAuditEvents`, `createUsageReportClientFromSession(...).getOrgUsageReport`.
- Credits are charged on attempt (failed runs cost too). Agents start with zero credit.
- Use `sandbox`/testnet; label it clearly in the UI.
- Never use `unsafe_trust_server` outside local dev.

## Security and privacy
- Secrets only in `.env` (gitignored); commit `.env.example`. Show `T3N_API_KEY` once, store safely.
- Never send profile values to the LLM, logs, analytics or error messages.
- Store only hashed DIDs in analytics.
- Validate every input (form URL must be `docs.google.com/forms/...`).
- Ask for explicit approval before every submission.
- Don't claim compliance or guarantees we haven't demonstrated.

## Metrics to track (honest, real)
Signups, unique DIDs, profiles completed, forms parsed, forms submitted, repeat users (2+ fills),
T3 credits from the org usage report, feedback with permission.

## Working rules for Claude
- Save tokens: read only the files needed, make small diffs, no long explanations, no re-reading
  files you just edited, no unrequested features.
- Distinguish tested from untested. Never report a T3 call as working unless it ran.
- Keep a checklist in `TODO.md` and update it.
- If a T3 capability is missing (e.g. docs.google.com not allowlistable), stop and report it.
  Fallback plan: OfferPulse (anonymous verified offer/stipend aggregates computed in the TEE).

## Milestones
- [ ] Day 1 (Dec 21–22): T3 spike: OTP → DID → profile map → contract → 1 real test-form submit.
      Then parser + LLM mapper + review screen + deploy.
- [ ] Day 2 (Dec 23): launch to student groups, `/stats` page, fix bugs, collect feedback.
- [ ] Day 3 (Dec 24): README, architecture diagram, CREDITS.md, demo video, submit by 18:00 IST.
