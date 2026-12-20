# BlindFill frontend handoff

Continue development in this directory, `blindfill/`. The sibling Sidekick.ai project has a separate frontend. Use the user's current message as the task. This file supplies context for that task.

## Start here

Read [README.md](README.md), [CLAUDE.md](CLAUDE.md), [TODO.md](TODO.md), [frontend instructions](frontend/AGENTS.md), and the [redesign report](frontend/REDESIGN.md). The [project brief](docs/brief.md) and [Terminal 3 findings](docs/t3-findings.md) explain the architecture. Check Git status and protect existing work, including untracked files. Verify assumptions against current source and [API routes](backend/src/server.ts).

BlindFill helps students fill Google Forms from a profile sealed inside Terminal 3 on testnet. The backend sends question metadata and profile key names to the AI. The contract resolves sealed values for submission after the user approves the form.

## Where to make changes

| File | Responsibility |
| --- | --- |
| [App.tsx](frontend/src/App.tsx) | Email and OTP, navigation, student profile, grant and revoke, session expiry, sign-out and public stats |
| [Fill.tsx](frontend/src/Fill.tsx) | Google Form URL, preparation, dynamic questions, sealed matches, manual overrides, approval, results and prefill fallback |
| [ui.tsx](frontend/src/ui.tsx) | Shared buttons, inputs, cards, headings, errors and asynchronous actions |
| [api.ts](frontend/src/api.ts) | JSON requests, session header, 401 handling and form types |
| [index.css](frontend/src/index.css) | Tailwind v4, local Inter font, emerald and stone palette, responsive layouts, focus and reduced motion |
| [Landscape.tsx](frontend/src/Landscape.tsx) | Local SVG landscape and paper airplane on the sign-in screen |

Reuse the existing React 19, strict TypeScript and Vite 8 components. Keep inputs at least 16px, controls labelled and keyboard accessible, and sealed badges understandable without colour. Design references and licenses are in [CREDITS.md](CREDITS.md) and the redesign report.

## Privacy and API rules

- Keep the Terminal 3 SDK on the backend. Keep the testnet label visible. Leave backend and contract code unchanged unless requested.
- Use the existing `/api` client. Never print secrets, codes, personal answers or profile values. Session storage is limited to the session token and private ID.
- Sign in through `POST /auth/start` and `POST /auth/verify`. Return to sign-in when a session expires.
- Send only nonempty profile fields to `POST /profile`. Saving replaces the entire profile. Clear the form after success. Never fetch sealed values.
- Grant and revoke through `POST /delegation` and `DELETE /delegation`.
- Strip query parameters before `POST /form/prepare`. Show sealed key names and allow manual corrections. If mapping is unavailable, offer manual answers.
- Require all mandatory answers and explicit approval before each `POST /form/fill`. Reset approval after edits and submission attempts. Send sealed answers as entry/key pairs and typed answers as entry/value pairs. Repeat checkbox entries for each selection.
- Only the submitted status indicates reported success. For Google sign-in or file uploads, use `POST /form/prefill-link` with typed answers only. This endpoint accepts one value per question. Make that limitation visible.
- Use only `GET /stats` for the public `#stats` page. Keep fixtures out of production.

## Run and verify

Run these commands from the BlindFill root in separate terminals. Check for existing servers first.

```powershell
Set-Location backend
npx tsx --env-file=../my-t3n-app/.env src/server.ts
```

```powershell
Set-Location frontend
npm run build
npm run dev
```

Vite serves port 5173 and proxies API requests to port 8787. Install dependencies from the lockfile if missing. Run the build again after changes. Check affected screens at 360, 390, 768, 1280 and 1440 pixels, including loading, errors, approval resets and overflow.

## Verification history and open work

The previous production build passed. Browser checks at all five widths used isolated API fixtures. The temporary browser script was outside the repository. Real local API checks covered public stats, unsigned profile access, invalid email and an unknown sign-in attempt.

Live email OTP, authenticated sealing and delegation through the UI, AI mapping and Google submission still need end-to-end verification. The last review reported a missing `ANTHROPIC_API_KEY`. Check configuration without exposing values. Use an authorized test inbox and an owned test form. Obtain explicit approval before submitting.

The contract currently treats HTTP 200 as success. Verify actual receipt in the owned form. Check the backend destination in `frontend/vercel.json` before deployment.

Implement the current request, run relevant checks, update the checklist when status changes and report exactly what was tested. Distinguish fixture results from live service results.
