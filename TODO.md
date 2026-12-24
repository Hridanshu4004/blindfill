# BlindFill TODO

## Day 1: T3 spike (blocks everything else)
- [x] Repo scaffold, backend deps, SDK 5.49.0 installed, docs + types read → docs/t3-findings.md
- [x] T3 Get Started done in my-t3n-app (IDs in its .env); contract builds via WSL (Smart App Control blocks native cargo)
- [x] Rust + wasm32-wasip2 (Windows) and in WSL
- [x] Profile design: sealed contract-only map `profiles` (Flight Booking pattern), not `{{profile.*}}` placeholders
- [x] `contract/` (from agent-vault-starter): save/forget-profile, profile-keys, fill-form. 7 unit tests pass. Registered id 1334
- [x] Fictional test profile sealed; agent granted fill-form + profile-keys, egress docs.google.com only
- [x] Agent funded 50 credits; profile-keys as agent returned key names (verified on testnet)
- [x] Test Google Form made (BlindFill Test: Name, Roll No, CGPA)
- [x] 1 real submit to our own test form via the enclave (docs.google.com egress works)
  - [x] Fixed: contract v0.2.0 submits via GET (no body). Real submit returned 200 + 3 fields. Confirm Responses = 1 on the form.
- [x] BlindFill confirmed (egress works); OfferPulse fallback not needed
- [x] Backend: form parser, Claude mapper (key names only), Express API (OTP sign-in, profile, delegation grant/revoke,
      prepare, fill, prefill-link, /stats). Typechecks; server boots. NOT tested against a live form or real OTP yet
- [ ] Verify Google success detection (a 200 might also be a re-rendered form with errors)
- [x] Frontend (Vite + React + Tailwind): sign-in, profile, grant/revoke, review + explicit approve, prefill fallback, stats. Builds; runs locally
- [x] Redesign frontend and check browser flow with isolated API fixtures at 360, 390, 768, 1280 and 1440 px. Local API checks covered stats and unauthenticated errors.
- [x] Email-OTP sign-in works on the live site
- [x] Contract v0.3.0 (id 1347): agent saves the profile for a student who granted it (students start with 0 credits). Verified with the dev account
- [x] Plan B, contract v0.4.0 (id 1360): new students with 0 credits get consent recorded by BlindFill and agent-direct calls. Verified on testnet with a fictional DID
- [ ] Plan B (agent-direct) refused by T3 since ~2026-12-24 (`not_a_tenant_member`); delegated path works for accounts with credits
- [ ] T3 reply (Telegram) on credits for end users; if they enable it, the real T3 grant path is used automatically
- [ ] ANTHROPIC_API_KEY added and valid, but the account has $0 credit → AI mapping off; app falls back to manual choice
- [x] README (architecture diagram, honest status), LICENSE (MIT + Apache-2.0 contract), render.yaml, vercel.json, parser test
- [x] Public GitHub repo pushed (github.com/Hridanshu4004/blindfill)
- [x] Commit + push the v0.2.0 contract fix
- [x] Render backend live: https://blindfill-api.onrender.com
- [x] Vercel frontend live: https://blindfill-dun.vercel.app (/api proxied to Render, verified)
- [x] Security pass: final JSON error handler (Express default logged raw request bodies = profile values), sign-in limits (3 per email / 15 min, 20 per min, 200 pending), server-side sign-out, readable zod errors, form fetch timeout, anti-framing headers on Vercel
- [ ] Events persist in a JSONL file; Render disk is wiped on redeploy → move to Supabase before launch
- [ ] Demo video

## Open decisions
- [x] License: repo MIT, `contract/` Apache-2.0 (derived from agent-vault-starter). Sidekick.ai credited for the idea only (CREDITS.md)
