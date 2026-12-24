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

## 2026-12-21: first real fill-form (testnet)
- profile-keys via agent: works. Agent's 50 credits ran out after few calls; funded +100.
- fill-form POST (urlencoded body) to docs.google.com → 400 `bad_request`,
  "contract error: http: host/http.parse_payload: expected value at line 1 column 1",
  request_id f7c32467-0b7c-42f5-b993-570426e1db5b. err.reason undefined (SDK hides body).
- Docs (http/placeholders/flight/common-errors pages) are silent on JSON-only bodies; placeholders only
  documented in bodies and only for schema fields (name/email), so no use for roll_no/cgpa.
- Attempt log (fix session): 1) register v0.2.0 (GET, no body) → id 1342, map ACL → 1334,1342, ~1420 credits.
  2) fill-form v0.2.0 → {"status":"submitted","http_code":200,"fields_filled":3}.
- Conclusion: the plain `http` host parses the REQUEST payload as JSON; HTML responses are fine.
  Google Forms accepts GET formResponse?entry.X=..., so submit works with payload None.
- Still to confirm: the test form's Responses count should be 1 (the 2 POST tries never left the host).

## 2026-12-22: new students can't grant (blocker)
- New email-OTP user (0 credits) → updateMemberDelegation fails:
  `InsufficientCredit (account=<student hex>, required=10000000000, available=0)` = 10,000 credits checked up front.
- Actual charge is far lower (dev account paid ~190 for a grant), so it is a balance pre-check.
- No sponsor/paymaster in SDK 5.49.0. Agent acting for a member needs member_delegation ∩ org_delegation,
  so the student's own grant can't be skipped. Self-admit welcome credits refuse non-wallet (email) users.
- Org funding (fundAgent works for any org member) would need 10,000 credits per student: not affordable.
- Dev account itself is at ~11,950: below 10,000 its own session calls (grant, register) would fail too.
- Asked T3 (Telegram) for a fix: mint/sponsor credits for end users, or a lower check on delegation.

## 2026-12-22: Plan B, contract v0.4.0 (id 1360)
- Ran: a direct agent call (no `pii_did`) to v0.3.0 `profile-keys` reached the contract
  (`contract error: no profile saved yet`, request_id c2901483-384f-4ddb-b7fd-50e1cdaf2fbb). No T3 gate blocks it.
- v0.4.0: when the caller is the BlindFill agent itself (not delegated, calling = authenticated = agent DID),
  input is `{subject: "did:t3n:<40 hex>", data}` and the record key is that subject. Anyone else: own DID, as before.
- Backend tries the student's T3 grant first; on InsufficientCredit it records consent in the session
  (`access: "app"`) and calls agent-direct with the DID from the student's own OTP session.
- Ran on testnet (fictional DID did:t3n:abab…): save-profile `{saved:true,keys:2}`, profile-keys `[cgpa,full_name]`,
  forget-profile `{deleted:true}`; agent-direct call with no subject: HTTP 403.
- Tradeoff: in app mode T3 does not enforce the student's consent, BlindFill does; T3's audit shows the agent as actor.
- A delegated call for the dev DID on v0.4.0 returned HTTP 403 without a fresh grant: grants look tied to the
  contract version. The app re-grants on every Allow.
- 2026-12-24: an external tester (own credits) made the T3 grant, then Seal failed with `not_a_tenant_member` (delegated call for a non-org member). Backend now falls back to app mode on that error.
- 2026-12-24: second dev account (did:t3n:2a07ce30…, 20,000 credits) cannot fund our agent: fundAgent needs an admin of the agent's org. Moved a copy there: org did:t3n:446cd741…, agent did:t3n:50993718… (funded 4,000), contract v0.5.0 id 1440, private map profiles, tenant grant to the agent. Every agent call still failed with `not_a_tenant_member` (tenant me() and myOrgs look the same as the working dev setup). Cause unknown; asked T3. Live app stays on the old tenant.
- 2026-12-24 ~19:50 IST: funded old agent +500 from the dev account (it worked below the 10,000 floor). Agent-direct calls (Plan B, no pii_did) on the OLD tenant now also fail with `not_a_tenant_member`; the same call worked on 2026-12-22, so T3 changed this. The delegated path works: profile-keys for the dev DID returned 4 key names.
- 2026-12-24 (after submit): `not_a_tenant_member` test with the second account as a student who has credits. It granted our agent (OK); delegated profile-keys failed; dev ran addOrganisationMember(ORG_DID, it) (OK): still failed; the student ran submitUserInput({profile:{}, organisationDid: <bare 40-hex ORG>}) (OK, userFound:true): still failed. Org membership is not what the gate checks. Only the tenant DID itself passes so far. Asked T3 what "tenant member" means. Note: organisation_did must be bare 40 hex (did:t3n: prefix is refused).
