import {
  useState,
  useEffect,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError("") };
}
export function ErrorBox({ message }: { message: string }) {
  return message ? (
    <div className="note error" role="alert">
      <AlertCircle />
      {message}
    </div>
  ) : null;
}
export function Button({
  loading,
  children,
  disabled,
  ...props
}: ComponentProps<"button"> & { loading?: string | false }) {
  return (
    <button {...props} className="primary" disabled={!!loading || disabled}>
      {loading ? (
        <>
          <LoaderCircle className="spin" />
          {loading}
        </>
      ) : (
        <>
          {children}
          <ArrowRight />
        </>
      )}
    </button>
  );
}
export function Input({
  label,
  icon: Icon,
  ...props
}: ComponentProps<"input"> & { label: string; icon?: LucideIcon }) {
  return (
    <label className="field">
      {label}
      <span>
        {Icon && <Icon />}
        <input autoComplete="off" maxLength={2000} {...props} />
      </span>
    </label>
  );
}
export function Title({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <div className="intro">
      <span className="tile">
        <Icon />
      </span>
      <h1>{title}</h1>
      <div>{children}</div>
    </div>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <section className="card panel">{children}</section>;
}
