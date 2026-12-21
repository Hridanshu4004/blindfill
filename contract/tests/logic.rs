use blindfill_contract::logic::*;

const FORM: &str = "1FAIpQLSdExampleFormId_abc-123";

fn profile() -> Profile {
    parse_profile(br#"{"full_name":"Asha Test","cgpa":"8.71","roll_no":"24DEC999","email":"asha@example.com"}"#).unwrap()
}

fn req(json: &str) -> FillRequest {
    parse_fill(json.as_bytes()).unwrap()
}

#[test]
fn builds_urlencoded_body_from_profile_and_typed_values() {
    let r = req(&format!(r#"{{"form_id":"{FORM}","answers":[
        {{"entry":"entry.111","key":"full_name"}},
        {{"entry":"entry.222","key":"cgpa"}},
        {{"entry":"entry.333","value":"Yes & no"}},
        {{"entry":"entry.444","value":"A"}},{{"entry":"entry.444","value":"B"}}],"page_count":2}}"#));
    let (body, n) = build_body(&r, &profile()).unwrap();
    assert_eq!(n, 5);
    assert_eq!(
        body,
        "entry.111=Asha+Test&entry.222=8.71&entry.333=Yes+%26+no&entry.444=A&entry.444=B&fvv=1&pageHistory=0%2C1"
    );
}

#[test]
fn errors_never_contain_a_value() {
    let r = req(&format!(r#"{{"form_id":"{FORM}","answers":[{{"entry":"entry.1","key":"tenth_percent"}}]}}"#));
    let err = build_body(&r, &profile()).unwrap_err().to_string();
    assert_eq!(err, "profile has no value for key: tenth_percent");
    for v in ["Asha", "8.71", "24DEC999", "asha@example.com"] {
        assert!(!err.contains(v));
    }
    let bad = parse_profile(br#"{"cgpa": 8.71}"#).unwrap_err().to_string();
    assert!(!bad.contains("8.71"), "{bad}");
}

#[test]
fn only_google_forms_host() {
    assert_eq!(form_response_url(FORM), format!("https://docs.google.com/forms/d/e/{FORM}/formResponse"));
    assert!(parse_fill(br#"{"form_id":"../../evil.com/x","answers":[{"entry":"entry.1","value":"a"}]}"#).is_err());
}

#[test]
fn rejects_bad_requests() {
    let bad = [
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[]}"#,
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[{"entry":"name","value":"a"}]}"#,
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[{"entry":"entry.1","key":"a","value":"b"}]}"#,
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[{"entry":"entry.1"}]}"#,
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[{"entry":"entry.1","value":"a"}],"page_count":0}"#,
        r#"{"form_id":"1FAIpQLSdExampleFormId_abc-123","answers":[{"entry":"entry.1","value":"a"}],"extra":1}"#,
    ];
    for b in bad {
        assert!(parse_fill(b.as_bytes()).is_err(), "accepted: {b}");
    }
}

#[test]
fn profile_key_rules() {
    assert!(parse_profile(br#"{"Full Name":"x"}"#).is_err());
    assert!(parse_profile(br#"{"1st":"x"}"#).is_err());
    assert!(parse_profile(br#"{"twelfth_percent":"91.2"}"#).is_ok());
}

#[test]
fn forget_is_self_only_and_subject_key_requires_user() {
    let user = [0x22; 20];
    assert_eq!(self_only_key(Some(&user), true), Err(FillError::DelegatedCallerNotAllowed));
    assert_eq!(self_only_key(None, false), Err(FillError::NoCallingUser));
    assert_eq!(subject_key(None), Err(FillError::NoCallingUser));
    assert!(subject_key(Some(&user)).is_ok());
}

#[test]
fn status_mapping() {
    assert_eq!(submit_status(200), "submitted");
    assert_eq!(submit_status(401), "needs_sign_in");
    assert_eq!(submit_status(400), "rejected");
    assert_eq!(submit_status(500), "failed");
}
