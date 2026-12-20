// Thin client for the BlindFill backend. No T3 SDK in the browser.
let session = sessionStorage.getItem("bf_session") ?? "";
export const setSession = (s: string) => {
  session = s;
  sessionStorage.setItem("bf_session", s);
};
export const hasSession = () => !!session;

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const active = session;
  const res = await fetch(`/api${path}`, {
    method,
    redirect: "error",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      "x-session": path === "/stats" ? "" : active,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && active && active === session && path !== "/stats") {
    window.dispatchEvent(new Event("expired"));
  }
  const data = await res.json().catch(() => null);
  if (!data)
    throw new Error(
      "The server did not respond as expected. Please try again.",
    );
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

export type Field = {
  entry: string;
  label: string;
  description: string;
  type: string;
  required: boolean;
  options: string[];
};
export type Prepared = {
  mapperUnavailable?: boolean;
  form: {
    publicId: string;
    title: string;
    fields: Field[];
    pageCount: number;
    needsSignIn: boolean;
  };
  mapping: {
    mappings: { entry: string; key: string }[];
    unmapped: string[];
  } | null;
};
