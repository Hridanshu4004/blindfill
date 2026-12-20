# BlindFill TODO

## Day 1: T3 spike (blocks everything else)
- [x] Repo scaffold, backend deps, SDK 5.49.0 installed, docs + types read → docs/t3-findings.md
- [x] T3 Get Started done in my-t3n-app (IDs in its .env); contract builds via WSL (Smart App Control blocks native cargo)
- [x] Rust + wasm32-wasip2 (Windows) and in WSL
- [x] Profile design: sealed contract-only map `profiles` (Flight Booking pattern), not `{{profile.*}}` placeholders
- [x] `contract/` (from agent-vault-starter): save/forget-profile, profile-keys, fill-form. 7 unit tests pass. Registered id 1334
- [x] Fictional test profile sealed; agent granted fill-form + profile-keys, egress docs.google.com only
- [x] Agent funded 50 credits; profile-keys as agent returned key names (verified on testnet)
- [ ] **You:** make a test Google Form (Name, Roll No, CGPA short answers), send its viewform link
- [ ] 1 real submit to OUR OWN test form → confirms docs.google.com egress works
- [ ] Decide: BlindFill vs OfferPulse fallback (only if egress is refused)
- [x] Backend: form parser, Claude mapper (key names only), Express API (OTP sign-in, profile, delegation grant/revoke,
      prepare, fill, prefill-link, /stats). Typechecks; server boots. NOT tested against a live form or real OTP yet
- [ ] Verify Google success detection (a 200 might also be a re-rendered form with errors)
- [x] Frontend (Vite + React + Tailwind): sign-in, profile, grant/revoke, review + explicit approve, prefill fallback, stats. Builds; runs locally
- [x] Redesign frontend and check browser flow with isolated API fixtures at 360, 390, 768, 1280 and 1440 px. Local API checks covered stats and unauthenticated errors.
- [ ] Test real email-OTP sign-in in the browser
- [ ] Add ANTHROPIC_API_KEY so AI mapping turns on (falls back to manual answers without it)
- [x] README (architecture diagram, honest status), LICENSE (MIT + Apache-2.0 contract), render.yaml, vercel.json, parser test
- [ ] Deploy: push public GitHub repo, Render backend, Vercel frontend (set backend URL in frontend/vercel.json)
- [ ] Events persist in a JSONL file; Render disk is wiped on redeploy → move to Supabase before launch
- [ ] Demo video

## Open decisions
- [x] License: repo MIT, `contract/` Apache-2.0 (derived from agent-vault-starter). Sidekick.ai credited for the idea only (CREDITS.md)
