# BlindFill: project context
Full brief is in docs/brief.md (mission, flow, stack, T3 rules, security, metrics, milestones). Follow it.
T3 facts verified so far: docs/t3-findings.md. Checklist: TODO.md.

Key rules:
- No profile values to the LLM, logs, analytics or errors. Hashed DIDs only in analytics.
- T3 SDK in the backend only. Read the .d.ts before using any method. Testnet only.
- Never report a T3 call as working unless it ran. Never fabricate users/metrics.
- Sidekick.ai (GPL-3.0) sits in ../Sidekick.ai-main: not used. If any code is reused → GPL-3.0 + CREDITS.md.
- Small diffs, no unrequested features, keep TODO.md current.
