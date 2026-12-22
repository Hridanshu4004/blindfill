//! BlindFill contract logic: validation and request building. No host calls,
//! so it runs under `cargo test` natively.
//! Caller-key pattern (self_only_key / subject_key / record_key) is derived from
//! Terminal-3/agent-vault-starter (Apache-2.0); the rest is written for BlindFill.
//!
//! Rule: no function here ever puts a profile VALUE into an error or a return
//! value. Errors name keys or entries only.

use std::collections::BTreeMap;
use std::fmt;

use serde::Deserialize;

pub const PROFILE_MAP_TAIL: &str = "profiles";
pub const FORMS_HOST: &str = "docs.google.com";

pub const MAX_KEYS: usize = 80;
pub const MAX_KEY_LEN: usize = 40;
pub const MAX_VALUE_LEN: usize = 2000;
pub const MAX_ANSWERS: usize = 200;
pub const MAX_PAGES: u32 = 50;

pub type Profile = BTreeMap<String, String>;

#[derive(Debug, PartialEq, Eq)]
pub enum FillError {
    NoCallingUser,
    DelegatedCallerNotAllowed,
    InvalidInput(String),
    NoProfile,
    CorruptProfile,
    MissingProfileKey(String),
}

impl fmt::Display for FillError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoCallingUser => f.write_str("no calling user: call through an authenticated T3N session"),
            Self::DelegatedCallerNotAllowed => f.write_str("only the user can do this for themselves; an agent cannot"),
            Self::InvalidInput(m) => write!(f, "invalid input: {m}"),
            Self::NoProfile => f.write_str("no profile saved yet"),
            Self::CorruptProfile => f.write_str("stored profile could not be read"),
            Self::MissingProfileKey(k) => write!(f, "profile has no value for key: {k}"),
        }
    }
}

// ---- caller rules (from agent-vault-starter) ----

pub fn self_only_key(calling_user: Option<&[u8]>, is_delegated: bool) -> Result<Vec<u8>, FillError> {
    let user = calling_user.ok_or(FillError::NoCallingUser)?;
    if is_delegated {
        return Err(FillError::DelegatedCallerNotAllowed);
    }
    Ok(record_key(user))
}

pub fn subject_key(calling_user: Option<&[u8]>) -> Result<Vec<u8>, FillError> {
    calling_user.map(record_key).ok_or(FillError::NoCallingUser)
}

pub fn record_key(did: &[u8]) -> Vec<u8> {
    hex::encode(did).into_bytes()
}

// ---- v0.4.0: BlindFill agent acting directly (no T3 member grant) ----
// New testnet users have 0 credits and cannot make the T3 grant. The BlindFill agent then calls
// directly and names the student in the input; the backend takes that DID from the student's own
// signed-in T3 session and records their consent. Only this agent DID may name a subject.

/// Compact DID (hex) of the BlindFill agent. Public identifier, not a secret.
pub const AGENT_DID_HEX: &str = "7879fa9c14b2556aead8123f8d30aa581e25a120";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct AgentCall {
    subject: String,
    #[serde(default)]
    data: Option<serde_json::Value>,
}

/// Returns (record key, the function's real input).
pub fn resolve_call(
    calling_user: Option<&[u8]>,
    authenticated: Option<&[u8]>,
    is_delegated: bool,
    input: &[u8],
) -> Result<(Vec<u8>, Vec<u8>), FillError> {
    let user = calling_user.ok_or(FillError::NoCallingUser)?;
    let agent = hex::decode(AGENT_DID_HEX).unwrap_or_default();
    let agent_direct = !is_delegated && user == agent.as_slice() && authenticated == Some(agent.as_slice());
    if !agent_direct {
        return Ok((record_key(user), input.to_vec()));
    }
    let call: AgentCall = serde_json::from_slice(input)
        .map_err(|_| FillError::InvalidInput("agent call needs {subject, data}".into()))?;
    let hex_id = call.subject.strip_prefix("did:t3n:").unwrap_or("");
    if hex_id.len() != 40 || !hex_id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) {
        return Err(FillError::InvalidInput("subject is not a did:t3n DID".into()));
    }
    if hex_id == AGENT_DID_HEX {
        return Err(FillError::InvalidInput("subject cannot be the agent".into()));
    }
    let data = call.data.unwrap_or_else(|| serde_json::Value::Object(Default::default()));
    let bytes = serde_json::to_vec(&data).map_err(|_| FillError::InvalidInput("bad data".into()))?;
    Ok((hex_id.as_bytes().to_vec(), bytes))
}

// ---- profile ----

fn valid_key(k: &str) -> bool {
    !k.is_empty()
        && k.len() <= MAX_KEY_LEN
        && k.bytes().next().is_some_and(|b| b.is_ascii_lowercase())
        && k.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

pub fn parse_profile(bytes: &[u8]) -> Result<Profile, FillError> {
    // serde's message can quote the offending value, so it is not passed on.
    let p: Profile = serde_json::from_slice(bytes)
        .map_err(|_| FillError::InvalidInput("profile must be a JSON object of string values".into()))?;
    if p.len() > MAX_KEYS {
        return Err(FillError::InvalidInput(format!("at most {MAX_KEYS} keys")));
    }
    for (k, v) in &p {
        if !valid_key(k) {
            return Err(FillError::InvalidInput(format!("bad key name: {k} (use lower_snake_case, max {MAX_KEY_LEN})")));
        }
        if v.len() > MAX_VALUE_LEN {
            return Err(FillError::InvalidInput(format!("value too long for key: {k}")));
        }
    }
    Ok(p)
}

// ---- form fill ----

/// One form answer. Either from the sealed profile (`key`) or typed by the
/// user on the review screen (`value`). Checkbox fields repeat the entry.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Answer {
    pub entry: String,
    #[serde(default)]
    pub key: Option<String>,
    #[serde(default)]
    pub value: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FillRequest {
    pub form_id: String,
    pub answers: Vec<Answer>,
    #[serde(default = "one")]
    pub page_count: u32,
}

fn one() -> u32 { 1 }

pub fn parse_fill(bytes: &[u8]) -> Result<FillRequest, FillError> {
    let r: FillRequest = serde_json::from_slice(bytes)
        .map_err(|e| FillError::InvalidInput(format!("bad fill request (line {}, column {})", e.line(), e.column())))?;
    if r.form_id.len() < 20 || r.form_id.len() > 120
        || !r.form_id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err(FillError::InvalidInput("form_id is not a Google Form public id".into()));
    }
    if r.answers.is_empty() || r.answers.len() > MAX_ANSWERS {
        return Err(FillError::InvalidInput(format!("need 1..={MAX_ANSWERS} answers")));
    }
    if r.page_count == 0 || r.page_count > MAX_PAGES {
        return Err(FillError::InvalidInput("page_count out of range".into()));
    }
    for a in &r.answers {
        let id = a.entry.strip_prefix("entry.").unwrap_or("");
        if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) {
            return Err(FillError::InvalidInput(format!("bad entry id: {}", a.entry)));
        }
        match (&a.key, &a.value) {
            (Some(_), None) | (None, Some(_)) => {}
            _ => return Err(FillError::InvalidInput(format!("{}: give exactly one of key or value", a.entry))),
        }
        if a.value.as_ref().is_some_and(|v| v.len() > MAX_VALUE_LEN) {
            return Err(FillError::InvalidInput(format!("{}: value too long", a.entry)));
        }
    }
    Ok(r)
}

pub fn form_response_url(form_id: &str) -> String {
    format!("https://{FORMS_HOST}/forms/d/e/{form_id}/formResponse")
}

/// application/x-www-form-urlencoded body. Resolves profile keys here, inside
/// the enclave. Returns (body, fields_filled).
pub fn build_body(req: &FillRequest, profile: &Profile) -> Result<(String, usize), FillError> {
    let mut out = String::new();
    let mut push = |k: &str, v: &str| {
        if !out.is_empty() { out.push('&'); }
        out.push_str(&urlencode(k));
        out.push('=');
        out.push_str(&urlencode(v));
    };
    for a in &req.answers {
        let v = match (&a.key, &a.value) {
            (Some(k), None) => profile.get(k).ok_or_else(|| FillError::MissingProfileKey(k.clone()))?.as_str(),
            (None, Some(v)) => v.as_str(),
            _ => unreachable!("checked in parse_fill"),
        };
        push(&a.entry, v);
    }
    push("fvv", "1");
    let history: Vec<String> = (0..req.page_count).map(|i| i.to_string()).collect();
    push("pageHistory", &history.join(","));
    Ok((out, req.answers.len()))
}

pub fn urlencode(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => o.push(b as char),
            b' ' => o.push('+'),
            _ => o.push_str(&format!("%{b:02X}")),
        }
    }
    o
}

/// Google returns 200 with a confirmation page on success. Anything else is not a submit.
pub fn submit_status(code: u16) -> &'static str {
    match code {
        200 => "submitted",
        401 | 403 => "needs_sign_in",
        400 => "rejected",
        _ => "failed",
    }
}
