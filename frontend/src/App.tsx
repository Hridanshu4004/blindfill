import { useEffect, useState } from "react";
import {
  ChartNoAxesColumn,
  ArrowLeft,
  ShieldCheck,
  LogOut,
  Mail,
  MailCheck,
  KeyRound,
  LockKeyhole,
  UserRound,
  GraduationCap,
  Link2,
  FileCheck2,
  Globe2,
  Users,
  LogIn,
  Files,
  Repeat2,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import { api, setSession, hasSession } from "./api";
import { Button, Card, Input, Title, useAction, ErrorBox } from "./ui";
import { Fill } from "./Fill";
import { Landscape } from "./Landscape";

const steps = ["Sign in", "Access", "Profile", "Fill form"];
export default function App() {
  const [stats, setStats] = useState(location.hash === "#stats");
  const [step, go] = useState(hasSession() ? 3 : 0);
  const [did, setDid] = useState(sessionStorage.getItem("bf_did") || "");
  const [expired, setExpired] = useState(false);
  function signOut(timeout = false) {
    if (!timeout) api("/auth/logout", {}).catch(() => {});
    setSession("");
    sessionStorage.removeItem("bf_did");
    setDid("");
    go(0);
    setExpired(timeout);
  }
  useEffect(() => {
    const change = () => setStats(location.hash === "#stats");
    const expire = () => signOut(true);
    window.addEventListener("hashchange", change);
    window.addEventListener("expired", expire);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("expired", expire);
    };
  }, []);
  return (
    <div className="shell">
      <header>
        <div className="brand">
          <span>
            <svg viewBox="0 0 32 32" fill="none" aria-hidden>
              <path d="M5 11 16 5l11 6-11 6z" fill="white" />
              <path
                d="m5 16 11 6 11-6M5 21l11 6 11-6"
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          BlindFill
        </div>
        <div className="network">Terminal 3 testnet</div>
        <a href={stats ? "#" : "#stats"}>
          {stats ? (
            <>
              <ArrowLeft />
              Back
            </>
          ) : (
            <>
              <ChartNoAxesColumn />
              Stats
            </>
          )}
        </a>
      </header>
      <main hidden={stats} className={step ? "workspace" : "welcome"}>
        {step === 0 ? (
          <SignIn
            expired={expired}
            done={(id) => {
              setDid(id);
              sessionStorage.setItem("bf_did", id);
              go(1);
              setExpired(false);
            }}
          />
        ) : (
          <>
            <nav aria-label="Form setup">
              {steps.map((name, i) => (
                <button
                  key={name}
                  aria-current={i === step ? "step" : undefined}
                  disabled={!i || step === i}
                  onClick={() => go(i)}
                >
                  <span>{i + 1}</span>
                  {name}
                </button>
              ))}
            </nav>
            {step === 1 ? (
              <Grant done={() => go(2)} />
            ) : step === 2 ? (
              <Profile done={() => go(3)} />
            ) : (
              <Fill />
            )}
            <div className="identity">
              <span>
                Your private ID <code>{did}</code>
              </span>
              <button onClick={() => signOut()}>
                <LogOut />
                Sign out
              </button>
            </div>
          </>
        )}
      </main>
      {stats && (
        <main className="workspace">
          <Stats />
        </main>
      )}
      <footer>
        <ShieldCheck />
        You review and approve every submission.
      </footer>
    </div>
  );
}
function SignIn({
  done,
  expired,
}: {
  done: (id: string) => void;
  expired: boolean;
}) {
  const [email, setEmail] = useState(""),
    [pending, setPending] = useState(""),
    [code, setCode] = useState("");
  const { run, busy, error, clear } = useAction();
  const send = () =>
    run(async () => {
      const data = await api<{ pendingId: string }>("/auth/start", { email });
      setPending(data.pendingId);
      setCode("");
    });
  const verify = () =>
    run(async () => {
      const data = await api<{ session: string; did: string }>("/auth/verify", {
        pendingId: pending,
        code,
      });
      if (!data.session || !data.did)
        throw Error("Could not verify your sign-in.");
      setSession(data.session);
      done(data.did);
    });
  return (
    <section className="card split">
      <div className="auth">
        {pending ? (
          <Title icon={MailCheck} title="Check your inbox">
            Enter the code sent to <strong>{email}</strong>.
          </Title>
        ) : (
          <Title icon={Mail} title="Sign in to BlindFill">
            Fill Google Forms from your saved profile without the AI ever seeing
            your details.
          </Title>
        )}
        {expired && !pending && (
          <p role="status" className="note">
            Your session expired. Sign in again.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            pending ? verify() : send();
          }}
        >
          {pending ? (
            <Input
              key="code"
              autoFocus
              label="Verification code"
              icon={KeyRound}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{4,8}"
              placeholder="4–8 digits"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              disabled={busy}
            />
          ) : (
            <Input
              key="email"
              label="Email address"
              type="email"
              autoComplete="email"
              icon={Mail}
              maxLength={200}
              placeholder="you@college.ac.in"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          )}
          <ErrorBox message={error} />
          <Button
            loading={busy && (pending ? "Please wait…" : "Sending code…")}
            disabled={pending ? code.length < 4 : false}
          >
            {pending ? "Verify code" : "Send sign-in code"}
          </Button>
        </form>
        {pending ? (
          <div className="flex justify-between">
            <button
              disabled={busy}
              onClick={() => {
                clear();
                setPending("");
                setCode("");
              }}
            >
              Change email
            </button>
            <button disabled={busy} onClick={send}>
              Resend code
            </button>
          </div>
        ) : (
          <p className="hint">
            <LockKeyhole />
            Passwordless sign-in with a one-time code
          </p>
        )}
      </div>
      <Landscape />
    </section>
  );
}
const groups: [LucideIcon, string, [string, string, string?][]][] = [
  [
    UserRound,
    "Personal details",
    [
      ["full_name", "Full name"],
      ["roll_no", "Roll number"],
      ["email", "College email", "email"],
      ["phone", "Phone", "tel"],
    ],
  ],
  [
    GraduationCap,
    "Academics",
    [
      ["college", "College"],
      ["branch", "Branch"],
      ["graduation_year", "Graduation year", "numeric"],
      ["cgpa", "CGPA", "decimal"],
      ["tenth_percent", "Class 10 marks (%)", "decimal"],
      ["twelfth_percent", "Class 12 marks (%)", "decimal"],
    ],
  ],
  [
    Link2,
    "Links",
    [
      ["resume_link", "Résumé link", "url"],
      ["linkedin", "LinkedIn", "url"],
      ["github", "GitHub", "url"],
    ],
  ],
];
function Profile({ done }: { done: () => void }) {
  const { run, error, busy } = useAction();
  const [values, set] = useState<Record<string, string>>({});
  const filled = Object.entries(values).filter(([, v]) => v.trim());
  return (
    <Card>
      <Title icon={UserRound} title="Your student profile">
        Add the details you want to reuse. Terminal 3 seals them and only field
        names are shared with the AI.
      </Title>
      <p className="note">
        Saving replaces your entire profile. Leave a field blank to omit it.
      </p>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (filled.length)
            run(async () => {
              const result = await api<{ saved: boolean }>(
                "/profile",
                Object.fromEntries(filled),
              );
              if (!result.saved) throw Error("Profile save was not confirmed.");
              set({});
              done();
            });
        }}
      >
        {groups.map(([Icon, name, fields]) => (
          <fieldset disabled={busy} key={name}>
            <legend>
              <Icon />
              {name}
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([key, label, mode]) => (
                <Input
                  key={key}
                  label={label}
                  inputMode={
                    mode as "numeric" | "decimal" | "email" | "tel" | "url"
                  }
                  value={values[key] ?? ""}
                  onChange={(e) => set({ ...values, [key]: e.target.value })}
                />
              ))}
            </div>
          </fieldset>
        ))}
        <ErrorBox message={error} />
        <Button disabled={!filled.length} loading={busy && "Sealing profile…"}>
          <LockKeyhole />
          Seal profile
        </Button>
      </form>
    </Card>
  );
}
function Permission({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
}) {
  return (
    <div className="permission">
      <Icon />
      <div>
        <h2>{title}</h2>
        {detail}
      </div>
    </div>
  );
}
function Grant({ done }: { done: () => void }) {
  const { run, error, busy } = useAction();
  const [revoked, set] = useState(false);
  return (
    <Card>
      <Title icon={ShieldCheck} title="Allow BlindFill access">
        Give the agent permission to seal your profile, match questions and fill forms.
        BlindFill pays the Terminal 3 credits. You can revoke access here at any time.
        On testnet, new accounts have no credits for the Terminal 3 grant, so BlindFill records your
        permission instead and its agent acts only for your signed-in account.
      </Title>
      <Permission
        icon={LockKeyhole}
        title="Seal your profile"
        detail="Saves the details you submit into your encrypted record so you don’t need testnet credits."
      />
      <Permission
        icon={KeyRound}
        title="Read field names"
        detail="The agent sees names like cgpa. It can’t read your saved values back."
      />
      <Permission
        icon={Globe2}
        title="Fill Google Forms"
        detail="Only docs.google.com is allowed. You review each form before sending your answers to its owner."
      />
      {revoked && (
        <p className="note" role="status">
          Access revoked. Your profile is still sealed.
        </p>
      )}
      <ErrorBox message={error} />
      <Button
        loading={busy && "Updating access…"}
        onClick={() =>
          run(async () => {
            await api("/delegation", {});
            done();
          })
        }
      >
        Allow access
      </Button>
      {!revoked && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api("/delegation", undefined, "DELETE");
              set(true);
            })
          }
        >
          Revoke access
        </button>
      )}
    </Card>
  );
}
const metrics: [string, string, LucideIcon][] = [
  ["unique_dids", "Unique users", Users],
  ["signins", "Sign-ins", LogIn],
  ["profiles_completed", "Profiles sealed", LockKeyhole],
  ["forms_parsed", "Forms read", Files],
  ["forms_submitted", "Forms submitted", FileCheck2],
  ["repeat_users", "Submitted 2+ forms", Repeat2],
];
function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
}) {
  return (
    <div className="card metric">
      <dt>
        <Icon />
        {label}
      </dt>
      <dd>{value.toLocaleString("en-IN")}</dd>
    </div>
  );
}
function Stats() {
  const [data, set] = useState<Record<string, number>>();
  const { run, error } = useAction();
  const load = () =>
    run(async () => {
      const result = await api<Record<string, number>>("/stats");
      if (metrics.some(([k]) => !Number.isFinite(result[k])))
        throw Error("Stats unavailable.");
      set(result);
    });
  useEffect(() => {
    load();
  }, []);
  return (
    <>
      <Title icon={ChartNoAxesColumn} title="Usage statistics">
        Public activity on Terminal 3 testnet. BlindFill counts users by hashed
        private ID.
      </Title>
      {error ? (
        <>
          <ErrorBox message={error} />
          <button onClick={load}>Retry</button>
        </>
      ) : data ? (
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {metrics.map(([key, label, icon]) => (
            <Stat key={key} label={label} icon={icon} value={data[key]} />
          ))}
        </dl>
      ) : (
        <p role="status">
          <LoaderCircle className="spin" /> Loading stats…
        </p>
      )}
    </>
  );
}
