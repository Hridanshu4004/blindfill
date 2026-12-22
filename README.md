# BlindFill

**Fill Google Forms from your profile without the AI ever seeing your details.**

Placement drives, internships, hackathons, club recruitments: every one is the same Google Form asking for your
name, roll number, CGPA and 10th/12th marks. BlindFill fills them for you. Your profile is sealed in a
[Terminal 3](https://docs.terminal3.io) TEE (trusted execution environment), and the AI only ever sees question
labels and the *names* of your fields.

> Runs on **Terminal 3 testnet**. Built for the Terminal 3 Build+Scale Agent Micro Grant.

## How it works

```mermaid
sequenceDiagram
    actor S as Student
    participant W as BlindFill web
    participant B as BlindFill API
    participant C as Claude
    participant T as T3 enclave (fill-form contract)
    participant G as docs.google.com

    S->>W: Sign in with email code
    W->>B: OTP
    B->>T: authenticate → student's DID
    S->>W: Allow agent (save-profile, profile-keys, fill-form; docs.google.com only)
    B->>T: updateMemberDelegation
    S->>W: Fill profile once
    B->>T: save-profile (agent, for this student; agent pays)<br/>sealed in a contract-only map
    S->>W: Paste a form link
    B->>G: fetch public form → field labels
    B->>T: profile-keys (agent) → key NAMES only
    B->>C: labels + key names → mapping
    W->>S: Review: "sealed" fields + questions to answer
    S->>W: Approve
    B->>T: fill-form (agent, for this student)
    T->>G: GET formResponse with real values (inside the enclave)
    T-->>B: { status, fields_filled } only
```

| Who | Sees your profile values? |
|---|---|
| Claude (the AI) | **No**: question labels and field names only |
| BlindFill agent / backend logs / analytics | **No**: the agent gets field names and a status; analytics store a hashed DID |
| The `fill-form` contract inside the TEE | Yes: it reads them to build the submission |
| Google (the form owner) | Yes: that's the point of submitting |

The backend handles your values once, when you save your profile, and passes them straight to the enclave
without logging or storing them. Answers you type on the review screen go the same way.

## Repo layout

| Path | What |
|---|---|
| `contract/` | Rust TEE contract (WASM): `save-profile`, `forget-profile`, `profile-keys`, `fill-form`. Apache-2.0, derived from [agent-vault-starter](https://github.com/Terminal-3/agent-vault-starter) |
| `backend/` | Express + `@terminal3/t3n-sdk`: OTP sign-in, form parser, Claude mapper, fill, `/api/stats` |
| `frontend/` | Vite + React + Tailwind. No T3 SDK in the browser |
| `my-t3n-app/` | Terminal 3 Get Started setup (org, agent, IDs in a git-ignored `.env`) |

## Run locally

```bash
# 1. Contract (Linux/WSL; needs rustup target wasm32-wasip2)
cd contract && cargo test && cargo build --target wasm32-wasip2 --release

# 2. One-time T3 setup (register, map, grant, fund). IDs go to my-t3n-app/.env
cd backend && npm i
npx tsx --env-file=../my-t3n-app/.env src/setup.ts --register

# 3. API + web
npx tsx --env-file=../my-t3n-app/.env src/server.ts      # :8787
cd ../frontend && npm i && npx vite                       # :5173
```

Env vars: see `.env.example`. Never commit `.env`.

## Status (honest)

- Verified on testnet: contract registered, profile sealed, agent read field names through `profile-keys`.
- Unit tests: contract (7) and form parser pass.
- Verified: a live Google Form submission through the enclave (HTTP 200, 3 fields) and email-OTP sign-in on the live site.
- New students start with 0 T3 credits, so the BlindFill agent pays for saving and filling (contract v0.3.0).
- Testnet: T3 checks for 10,000 credits on the student's own account before their grant to the agent. When that
  fails, BlindFill records the student's consent itself and the agent calls the contract directly, naming the
  student's DID from their own sign-in (contract v0.4.0). In that mode BlindFill, not T3, enforces consent;
  the profile is still sealed in the enclave and keyed to the student's DID.
- Forms that need Google sign-in or file upload can't be auto-submitted; BlindFill gives a prefilled link instead.

## Credits

See [CREDITS.md](CREDITS.md) for frontend design references, Inter and Lucide licenses, and project credits. The idea of an AI that fills forms from a user-controlled profile comes from
[Sidekick.ai](https://github.com/heemankv/Sidekick.ai). No Sidekick.ai code is used.

## License

MIT, except `contract/` (Apache-2.0). See [LICENSE](LICENSE).
