# BlindFill frontend: context for coding agents

## What BlindFill is
A web app that fills Google Forms (placement drives, internships, hackathons, club recruitments) for Indian
college students from a profile they save once. The profile is sealed in a Terminal 3 TEE (trusted execution
environment). **The AI never sees profile values**: it sees question labels and profile field *names* only.
Runs on Terminal 3 **testnet**; the UI must say so.

Users are students arriving from a WhatsApp/Telegram link, mostly **on phones**. Every extra step loses users.
The first screen must make the privacy promise clear in one sentence and get them signing in.

## Hard rules (do not break)
1. **No Terminal 3 SDK in the browser.** All T3 work happens in `../backend`. The frontend only calls `/api/*`.
2. **Never log, store or send profile values anywhere** except the request body of `POST /api/profile` and the
   user-typed answers in `POST /api/form/fill` / `/api/form/prefill-link`. No `console.log` of form data, no analytics
   SDKs, no localStorage/sessionStorage of profile values. Clear the profile form state after saving.
3. **Explicit approval before every submission.** The fill button stays disabled until the user ticks the approval box.
4. Fields filled from the profile are shown as **"sealed"** with the key name (e.g. `cgpa`). Never show or fetch
   their values. The backend can't return them anyway.
5. Don't claim guarantees we haven't shown (no "100% secure", "compliant", user counts, testimonials).
   Stats come only from `GET /api/stats`.
6. Don't change `../backend` or `../contract` unless asked. If the UI needs an API change, describe it instead.

## Stack and files
Vite 8 + React 19 + TypeScript (strict) + Tailwind CSS v4 (`@import "tailwindcss"` in `src/index.css`,
plugin `@tailwindcss/vite`). No other UI libraries unless clearly worth it; keep the bundle small.

| File | Purpose |
|---|---|
| `src/api.ts` | `api(path, body?, method?)` fetch helper. Sends `x-session` header. `setSession`, `hasSession`. Types `Field`, `Prepared` |
| `src/App.tsx` | Current working UI: header (testnet badge, Stats link), 4-step flow, review screen, stats. Rewrite freely, keep behaviour |
| `vite.config.ts` | Dev proxy `/api` → `http://localhost:8787` |
| `vercel.json` | Prod rewrite `/api/*` → backend (URL placeholder) + SPA fallback |

## User flow
1. **Sign in**: email → `POST /api/auth/start` → code from inbox → `POST /api/auth/verify` → keep `session` (sessionStorage ok) and show the DID small.
2. **Your profile**: fields below → `POST /api/profile`. Only send non-empty fields. Saving again replaces the whole profile, so tell the user.
3. **Allow the agent**: explain the grant plainly → `POST /api/delegation`. Also a Revoke button → `DELETE /api/delegation`.
4. **Fill a form**: paste link → `POST /api/form/prepare` → review screen → approve → `POST /api/form/fill` → result.
   If `form.needsSignIn`: no auto-submit; user types answers → `POST /api/form/prefill-link` → show link to open.
5. **Stats** page (`#stats`): `GET /api/stats`, public, no sign-in.

Profile keys (lower_snake_case, max 40 chars, values max 2000 chars, max 80 keys):
`full_name, roll_no, email, phone, college, branch, graduation_year, cgpa, tenth_percent, twelfth_percent,
resume_link, linkedin, github`. Allowing a user-added custom field is fine if its key passes `^[a-z][a-z0-9_]{0,39}$`.

## API contract (backend/src/server.ts)
All JSON. Errors: non-2xx with `{ "error": string }` (never contains profile values; show it to the user).
`401 { error: "not signed in" }` → send the user back to sign-in. Header `x-session: <session>` on signed-in calls.

| Method, path | Body | 200 response |
|---|---|---|
| `POST /api/auth/start` | `{ email }` | `{ pendingId }` (an email code is sent) |
| `POST /api/auth/verify` | `{ pendingId, code }` (code 4–8 digits) | `{ session, did }` |
| `POST /api/profile` | `{ [key]: string }` | `{ saved: true, keys: number }` |
| `POST /api/delegation` | `{}` | `{ granted: [...], hosts: ["docs.google.com"], mode: "t3" \| "app" }` (call before profile/form) |
| `DELETE /api/delegation` | none | `{ revoked: true }` |
| `POST /api/form/prepare` | `{ url }` (`https://docs.google.com/forms/d/e/<id>/viewform`) | `{ form, mapping, mapperUnavailable? }` |
| `POST /api/form/fill` | `{ approved: true, form_id, page_count, answers }` | `{ status, fieldsFilled }` |
| `POST /api/form/prefill-link` | `{ form_id, values: { "entry.N": string } }` | `{ url }` |
| `GET /api/stats` | none | `{ network, unique_dids, signins, profiles_completed, forms_parsed, forms_submitted, repeat_users }` |

`form`: `{ publicId, title, pageCount, needsSignIn, fields: Field[] }`
`Field`: `{ entry: "entry.123", label, description, type, required, options: string[] }`,
`type` ∈ `short | paragraph | choice | dropdown | checkbox | scale | date | time | grid | file | unsupported`.
`mapping`: `{ mappings: [{ entry, key }], unmapped: [entry] }`, or `null` when the form needs sign-in or has no fields.
`mapperUnavailable: true` means the AI was unavailable and every question is unmapped; say "answer these yourself", it's not an error.

`answers` for fill: one item per answer, either `{ entry, key }` (sealed, from profile) or `{ entry, value }` (typed).
Checkbox questions send one `{ entry, value }` per ticked option. Skip empty typed answers.
Block submit while any `required` field is neither mapped nor answered.
`grid`, `file`, `unsupported` can't be filled: show "not supported yet, left blank".
`status` ∈ `submitted | rejected | needs_sign_in | failed`. Only `submitted` is success.
Slow calls: `prepare` and `fill` take a few seconds (T3 + Google + AI). Show progress and disable buttons.

## Design direction
- Calm, trustworthy, student-friendly; stone/neutral palette with one accent. Mobile first (360px wide),
  then desktop max-width ~768px. Big tap targets; inputs ≥16px font so iOS doesn't zoom.
- The review screen is the hero: each question shows its label and either a green "sealed · cgpa" chip or an
  input. Make it obvious which answers came from the profile and which the user typed.
- Plain English, short sentences. No crypto jargon on the main path ("enclave" is ok once; explain DID as
  "your private ID").
- Accessible: labels on every input, visible focus, enough contrast, works with keyboard.

## Run
```bash
cd ../backend && npx tsx --env-file=../my-t3n-app/.env src/server.ts   # API on :8787 (needs T3 env)
cd ../frontend && npm i && npx vite                                     # http://localhost:5173
npm run build                                                           # must pass: tsc --noEmit && vite build
```

## Done when
- `npm run build` passes with no type errors.
- The full flow works at 360px and desktop widths: sign in, profile, allow, prepare, review, approve, result, and
  the prefill-link fallback.
- No profile value appears in console output, storage, URLs (except the prefill link the user asked for) or
  network calls other than the ones listed above.
