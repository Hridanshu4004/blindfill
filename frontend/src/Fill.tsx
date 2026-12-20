import { useState } from "react";
import {
  Link2,
  ClipboardCheck,
  LockKeyhole,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  PenLine,
} from "lucide-react";
import { api, type Prepared, type Field } from "./api";
import { Card, Title, Input, Button, ErrorBox, useAction } from "./ui";

type Result = {
  status: "submitted" | "failed" | "rejected" | "needs_sign_in";
  fieldsFilled: number;
};
type Answer = { entry: string; key: string } | { entry: string; value: string };
const supported = (f: Field) =>
  !["file", "unsupported", "grid"].includes(f.type);
export function Fill() {
  const [url, setUrl] = useState("");
  const [prep, setPrep] = useState<Prepared>();
  const { busy, error, run } = useAction();
  if (prep)
    return (
      <Review
        prep={prep}
        back={() => {
          setPrep(undefined);
          setUrl("");
        }}
      />
    );
  return (
    <Card>
      <Title icon={Link2} title="Fill a Google Form">
        Paste the full form link. You’ll review the matches and add any missing
        answers before submitting.
      </Title>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const clean = url.trim().split(/[?#]/)[0];
            if (
              !/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]{20,120}\/viewform$/.test(
                clean,
              )
            )
              throw Error(
                "Open the form and copy the full docs.google.com link ending in /viewform.",
              );
            setUrl(clean);
            const data = await api<Prepared>("/form/prepare", { url: clean });
            if (
              !Array.isArray(data.form?.fields) ||
              clean !==
                "https://docs.google.com/forms/d/e/" +
                  data.form.publicId +
                  "/viewform"
            )
              throw Error("Could not read this form.");
            setPrep(data);
          });
        }}
      >
        <Input
          label="Google Form link"
          icon={Link2}
          type="url"
          required
          disabled={busy}
          maxLength={10000}
          placeholder="https://docs.google.com/forms/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <ErrorBox message={error} />
        <Button loading={busy && "Reading questions and matching fields…"}>
          Prepare form
        </Button>
        <p className="hint">
          For a forms.gle link, open it first and copy the full URL.
        </p>
      </form>
    </Card>
  );
}
function Sealed({ name }: { name: string }) {
  return (
    <span className="sealed">
      <LockKeyhole />
      sealed · <code>{name}</code>
    </span>
  );
}
function Review({ prep, back }: { prep: Prepared; back: () => void }) {
  const { form, mapping, mapperUnavailable } = prep;
  const { publicId: form_id, fields } = form;
  const [manual, setManual] = useState<string[]>([]);
  const [values, set] = useState<Record<string, string[]>>({});
  const [approved, approve] = useState(false);
  const [link, setLink] = useState("");
  const [result, finish] = useState<Result>();
  const { busy, error, run, clear } = useAction();
  const fallback = form.needsSignIn || result?.status === "needs_sign_in";
  const original = "https://docs.google.com/forms/d/e/" + form_id + "/viewform";
  const keys = new Map(
    fallback || mapperUnavailable
      ? []
      : mapping?.mappings.map((m) => [m.entry, m.key]),
  );
  const rows = fields.map((f) => {
    const name =
      supported(f) && !manual.includes(f.entry) ? keys.get(f.entry) : undefined;
    const typed = (values[f.entry] || []).filter((v) => v.trim());
    return { f, name, typed };
  });
  const answers = rows.flatMap(({ f: { entry }, name, typed }): Answer[] =>
    name ? [{ entry, key: name }] : typed.map((value) => ({ entry, value })),
  );
  const missing = rows.filter(
    ({ f, name, typed }) => f.required && !name && !typed.length,
  );
  const blocked =
    missing.some(({ f }) => !supported(f)) ||
    !fields.length ||
    form.pageCount > 50;
  const sealed = rows.filter((r) => r.name).length;
  const ready =
    !blocked && !missing.length && answers.length > 0 && answers.length <= 200;
  function reset() {
    approve(false);
    setLink("");
    clear();
  }
  function submit() {
    if (!ready || !approved || fallback || busy) return;
    approve(false);
    run(async () => {
      const response = await api<Result>("/form/fill", {
        approved: true,
        form_id,
        page_count: form.pageCount,
        answers,
      });
      finish(response);
      if (response.status === "submitted") set({});
    });
  }
  function prefill() {
    run(async () => {
      if (rows.some((row) => row.typed.length > 1))
        throw Error(
          "Choose one option per checkbox question for the link. Add the others in Google Forms.",
        );
      const entries = rows
        .filter((r) => r.typed.length)
        .map(({ f, typed }) => [f.entry, typed[0]]);
      const { url } = await api<{ url: string }>("/form/prefill-link", {
        form_id,
        values: Object.fromEntries(entries),
      });
      if (!url.startsWith(original + "?")) throw Error("Unexpected form link.");
      setLink(url);
    });
  }
  if (result && !fallback) {
    const ok = result.status === "submitted";
    return (
      <Card>
        <Title
          icon={ok ? CheckCircle2 : AlertCircle}
          title={
            ok
              ? "Form submitted"
              : result.status === "rejected"
                ? "Google rejected the form"
                : "Submission unconfirmed"
          }
        >
          {form.title || "Untitled form"}
        </Title>
        <p role="status" className="note">
          {ok
            ? "BlindFill reported " +
              result.fieldsFilled +
              " answers submitted."
            : "Check Google Forms before retrying to avoid sending a duplicate."}
        </p>
        {!ok && (
          <button className="secondary" onClick={() => finish(undefined)}>
            Review again
          </button>
        )}
        <Button onClick={back}>Fill another form</Button>
      </Card>
    );
  }
  return (
    <Card>
      <button disabled={busy} onClick={back}>
        <ArrowLeft />
        Change form
      </button>
      <Title
        icon={ClipboardCheck}
        title={fallback ? "Finish in Google Forms" : "Review answers"}
      >
        {form.title || "Untitled form"}
      </Title>
      {fallback ? (
        <p className="note">
          Google requires sign-in or a file upload. Only answers you enter here
          go into the link, which may appear in browser history. Complete and
          submit the form on Google.
        </p>
      ) : (
        <>
          <div className="summary">
            <span>
              <LockKeyhole />
              {sealed} sealed
            </span>
            <span>
              <PenLine />
              {fields.filter(supported).length - sealed} manual
            </span>
          </div>
          <p>
            {mapperUnavailable
              ? "Automatic matching is unavailable. Answer these questions yourself."
              : "Check each field name. Sealed answers come from your profile and stay hidden here."}
          </p>
        </>
      )}
      <fieldset disabled={busy} className="questions">
        {rows.map(({ f, name }, i) => {
          const change = (next: string[]) => {
            reset();
            set({ ...values, [f.entry]: next });
          };
          return (
            <div className="question" key={f.entry}>
              <div id={f.entry} className="label">
                <span>{i + 1}.</span> {f.label || "Untitled question"}
                {f.required && <small> Required</small>}
              </div>
              {f.description && <p className="text-sm">{f.description}</p>}
              {!supported(f) ? (
                <p>Not supported yet, left blank.</p>
              ) : (
                <>
                  {name ? (
                    <Sealed name={name} />
                  ) : (
                    <Question
                      f={f}
                      value={values[f.entry] || []}
                      change={change}
                      fallback={fallback}
                    />
                  )}
                  {keys.has(f.entry) && (
                    <button
                      type="button"
                      onClick={() => {
                        change([]);
                        setManual(
                          name
                            ? [...manual, f.entry]
                            : manual.filter((x) => x !== f.entry),
                        );
                      }}
                    >
                      {name ? "Answer manually" : "Use sealed answer"}
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </fieldset>
      <ErrorBox message={error} />
      {fallback ? (
        <>
          {link ? (
            <a className="primary" href={link} target="_blank" rel="noreferrer">
              Open prefilled form
              <ExternalLink />
            </a>
          ) : (
            <Button loading={busy && "Creating link…"} onClick={prefill}>
              Create prefilled link
            </Button>
          )}
        </>
      ) : blocked ? (
        <>
          <p className="note">
            BlindFill can’t complete this form. Finish it directly on Google.
          </p>
          <a href={original} target="_blank" rel="noreferrer">
            Open Google Form
            <ExternalLink />
          </a>
        </>
      ) : (
        <>
          {!ready && (
            <p className="note" role="status">
              {missing.length
                ? missing.length === 1
                  ? "One required question left."
                  : missing.length + " required questions left."
                : answers.length
                  ? "Reduce your selection to 200 answers."
                  : "Add at least one answer."}
            </p>
          )}
          {error && (
            <p>
              Check whether Google received your answers before trying again.
            </p>
          )}
          <label className="approval">
            <input
              type="checkbox"
              disabled={busy || !ready}
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I reviewed these answers and approve sending them to the form owner.
          </label>
          <Button
            loading={busy && "Submitting form…"}
            disabled={!approved || !ready}
            onClick={submit}
          >
            Submit form
          </Button>
        </>
      )}
    </Card>
  );
}
function Question({
  f,
  value,
  change,
  fallback,
}: {
  f: Field;
  value: string[];
  change: (next: string[]) => void;
  fallback: boolean;
}) {
  const props = {
    "aria-labelledby": f.entry,
    value: value[0] || "",
    autoComplete: "off",
    onChange: (e: { target: { value: string } }) => change([e.target.value]),
  };
  if (f.type === "checkbox" && f.options.length)
    return (
      <div role="group" aria-labelledby={f.entry}>
        {fallback && (
          <p className="text-sm">
            Links accept one selection. Add any others on Google.
          </p>
        )}
        {f.options.map((o, i) => (
          <label key={i} className="option">
            <input
              type="checkbox"
              checked={value.includes(o)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? fallback
                      ? [o]
                      : [...value, o]
                    : value.filter((x) => x !== o),
                )
              }
            />
            {o}
          </label>
        ))}
      </div>
    );
  if (["choice", "dropdown", "scale"].includes(f.type) && f.options.length)
    return (
      <select {...props}>
        <option value="">Choose an option</option>
        {f.options.map((o, i) => (
          <option key={i}>{o}</option>
        ))}
      </select>
    );
  if (f.type === "paragraph")
    return (
      <textarea
        {...props}
        rows={3}
        maxLength={2000}
        placeholder="Your answer"
      />
    );
  return (
    <input
      {...props}
      maxLength={2000}
      type={["date", "time"].includes(f.type) ? f.type : "text"}
      placeholder="Your answer"
    />
  );
}
