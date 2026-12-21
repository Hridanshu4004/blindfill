//! `z:<tenant>:blindfill` — fill Google Forms from a profile sealed in the enclave.
//! Modified from Terminal-3/agent-vault-starter (Apache-2.0) for BlindFill.
//!
//! Map (create before first use, read/write for this contract only):
//! - `profiles`: `hex(user DID)` → the user's profile as JSON { key: value }.
//!
//! Values leave the enclave only in the POST body to docs.google.com. They are
//! never logged, never returned, never put in an error or a `custom` label.

extern crate alloc;

pub mod logic;

#[cfg(target_arch = "wasm32")]
mod guest {
    use alloc::format;
    use alloc::string::{String, ToString};
    use alloc::vec::Vec;

    use serde_json::json;

    use super::logic::{self, FillError};

    wit_bindgen::generate!({
        world: "blindfill",
        path: "wit",
        generate_all,
    });

    use exports::z::blindfill::contracts::{GenericInput, Guest};
    use host::interfaces::{http, kv_store, logging};
    use host::tenant::tenant_context;

    fn profile_map() -> String {
        format!("z:{}:{}", hex::encode(tenant_context::tenant_did()), logic::PROFILE_MAP_TAIL)
    }

    fn input(req: &GenericInput) -> Result<&[u8], String> {
        req.input.as_deref().ok_or_else(|| FillError::InvalidInput("missing input".to_string()).to_string())
    }

    fn reply(value: serde_json::Value) -> Result<Vec<u8>, String> {
        serde_json::to_vec(&value).map_err(|e| e.to_string())
    }

    fn load_profile(key: &[u8]) -> Result<logic::Profile, String> {
        let bytes = kv_store::get(&profile_map(), key)?.ok_or_else(|| FillError::NoProfile.to_string())?;
        serde_json::from_slice(&bytes).map_err(|_| FillError::CorruptProfile.to_string())
    }

    struct Component;

    impl Guest for Component {
        fn save_profile(req: GenericInput) -> Result<Vec<u8>, String> {
            // Uses subject_key so the user can delegate save-profile to the funded agent
            // (new email-OTP users start with 0 T3 credits). Calling user DID is verified by the host.
            let key = logic::subject_key(tenant_context::calling_user_did().as_deref()).map_err(|e| e.to_string())?;
            let profile = logic::parse_profile(input(&req)?).map_err(|e| e.to_string())?;
            let bytes = serde_json::to_vec(&profile).map_err(|e| e.to_string())?;
            kv_store::put(&profile_map(), &key, &bytes)?;
            logging::info("save-profile: saved")?;
            reply(json!({ "saved": true, "keys": profile.len(), "custom": { "bf_op": "save_profile" } }))
        }

        fn forget_profile(_req: GenericInput) -> Result<Vec<u8>, String> {
            let key = logic::self_only_key(tenant_context::calling_user_did().as_deref(), tenant_context::is_delegated())
                .map_err(|e| e.to_string())?;
            let deleted = kv_store::delete(&profile_map(), &key)?;
            logging::info("forget-profile: deleted")?;
            reply(json!({ "deleted": deleted, "custom": { "bf_op": "forget_profile" } }))
        }

        fn profile_keys(_req: GenericInput) -> Result<Vec<u8>, String> {
            let key = logic::subject_key(tenant_context::calling_user_did().as_deref()).map_err(|e| e.to_string())?;
            let profile = load_profile(&key)?;
            let keys: Vec<&String> = profile.keys().collect();
            reply(json!({ "keys": keys, "custom": { "bf_op": "profile_keys" } }))
        }

        fn fill_form(req: GenericInput) -> Result<Vec<u8>, String> {
            let key = logic::subject_key(tenant_context::calling_user_did().as_deref()).map_err(|e| e.to_string())?;
            let fill = logic::parse_fill(input(&req)?).map_err(|e| e.to_string())?;
            let profile = load_profile(&key)?;
            let (body, fields_filled) = logic::build_body(&fill, &profile).map_err(|e| e.to_string())?;

            // GET with the answers in the query string and no request body: T3's plain `http`
            // host failed with `host/http.parse_payload` on a urlencoded POST body (testnet, 2026-12-21).
            let url = format!("{}?{}", logic::form_response_url(&fill.form_id), body);
            let (status, code) = match http::call(&http::Request {
                method: http::Verb::Get,
                url,
                headers: None,
                payload: None,
            }) {
                Ok(resp) => (logic::submit_status(resp.code), resp.code),
                // The host could not parse Google's HTML reply. The request was sent, but the outcome is unknown.
                Err(e) if e.contains("parse_payload") => ("unconfirmed", 0),
                Err(e) => return Err(format!("http: {e}")),
            };
            logging::info(&format!("fill-form: http {code} -> {status}"))?;
            // The response page is never returned: only a status and a count.
            reply(json!({
                "status": status,
                "http_code": code,
                "fields_filled": fields_filled,
                "custom": { "bf_op": "fill_form", "bf_status": status, "bf_fields": fields_filled.to_string() },
            }))
        }
    }

    export!(Component);
}
