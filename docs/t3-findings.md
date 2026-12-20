# Terminal 3 findings (SDK @terminal3/t3n-sdk 5.49.0, docs read 2026-12-21)

Status key: VERIFIED-TYPES = confirmed in installed .d.ts; DOCS = stated in docs; UNTESTED = not run yet.

## Auth (VERIFIED-TYPES, UNTESTED)
- `client.authenticate(createEmailOtpAuthInput({ email, getOtpCode, locale? }))` → `Did` (`did.value`).
- Same email via Google OIDC resolves to the same DID.
- Client: `new T3nClient({ baseUrl, wasmComponent, trustAnchor, handlers })`, `handlers = createDefaultHandlers(baseUrl, trustAnchor)`.
- Do NOT call `runOtpThenUserInput` after email-OTP login (sends a second OTP); use `submitUserInput` directly.

## Profile storage: two options
- A. User profile (`submitUserInput({ profile })`). `UserInputProfile` has fixed fields (first_name, last_name,
  email_address, phone_number, address...) plus an open `[key: string]: unknown`.
  DOCS: placeholders `{{profile.<field>}}` only resolve fields "the schema carries" → cgpa, roll_no, 10th/12th %
  probably CAN'T be templated. **Test this first.**
- B. Tenant map: `tenant.maps.create({ tail, visibility: "private", readers: { only: [contractId] }, writers })`,
  `entrySet(tail, key, value)`, `entryGet(tail, key) → string|null`. Maps are owned by the tenant (our org),
  keyed per user. The contract reads the profile inside the TEE and builds the POST body itself.
  Honest wording: "encrypted in a TEE-only map, readable only by the fill_form contract". NOT "stored under your DID".
- Plan: A for standard fields if placeholders work; B for academic fields. Decide after the spike.

## Delegation / egress (VERIFIED-TYPES, UNTESTED)
- `updateMemberDelegation(BoundGrant | BoundGrant[])`; BoundGrant = `{ grantee, contract_id, function, scopes,
  version_req?, allowed_hosts?, window? }`. Use `fanOutGrant` helper. Hosts come from the user's grant, not the contract.
- Host not listed → contract runs but call fails `host/http.egress_denied` (credits still charged).
- Whether `docs.google.com` is accepted is UNKNOWN → spike step 4. If refused → OfferPulse fallback.
- Limits: public addresses only, 30 s timeout, 10 MiB response. A call may run more than once (503 retry) → submissions may duplicate. Must dedupe or warn.

## Contracts (VERIFIED-TYPES)
- `tenant.contracts.register({ tail, version, wasm })` → `{ name, contract_id }`.
- `tenant.contracts.execute(tail, { version, functionName, input })`.
- Contract = Rust → wasm32-wasip2, imports `host:interfaces/http-with-placeholders@2.4.0`.
- **Rust is not installed on this machine** (needs rustup + `wasm32-wasip2` target).

## Credits / metrics
- `createAgent(orgDid, name, { initialCredits })`, `fundAgent(agentDid, amount)`. 1 credit = 1,000,000 base units.
- No call shows an agent's balance; can't self-fund org balance.
- `createUsageReportClientFromSession(t3n, baseUrl).getOrgUsageReport({ orgDid, fromMs, toMs })` (org admin only).
