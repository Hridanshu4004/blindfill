// Parse a public Google Form into fields from its FB_PUBLIC_LOAD_DATA_ blob.
// Written fresh for BlindFill. The blob layout is undocumented by Google; we parse defensively.

export type FieldType =
  | "short" | "paragraph" | "choice" | "dropdown" | "checkbox"
  | "scale" | "date" | "time" | "grid" | "file" | "unsupported";

export interface FormField {
  entry: string;          // "entry.123456"
  label: string;
  description: string;
  type: FieldType;
  required: boolean;
  options: string[];      // for choice/dropdown/checkbox/scale
}

export interface ParsedForm {
  publicId: string;       // the /forms/d/e/<publicId>/ part
  title: string;
  fields: FormField[];
  pageCount: number;      // section breaks + 1, for pageHistory
  needsSignIn: boolean;   // file upload or sign-in wall → prefilled-link fallback
}

const TYPE: Record<number, FieldType> = {
  0: "short", 1: "paragraph", 2: "choice", 3: "dropdown", 4: "checkbox",
  5: "scale", 7: "grid", 9: "date", 10: "time", 13: "file",
};

const FORM_URL = /^https:\/\/docs\.google\.com\/forms\/d\/e\/([A-Za-z0-9_-]{20,})\/viewform(?:[?#].*)?$/;

/** Only accept public docs.google.com/forms/d/e/<id>/viewform URLs. forms.gle short links must be resolved first. */
export function parseFormUrl(url: string): string {
  const m = FORM_URL.exec(url.trim());
  if (!m) throw new Error("URL must be https://docs.google.com/forms/d/e/<id>/viewform");
  return m[1];
}

export function parseFormHtml(html: string, publicId: string): ParsedForm {
  const needsSignInWall = /accounts\.google\.com\/(ServiceLogin|v3\/signin)/.test(html) && !html.includes("FB_PUBLIC_LOAD_DATA_");
  if (needsSignInWall) return { publicId, title: "", fields: [], pageCount: 1, needsSignIn: true };

  const m = /FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(html);
  if (!m) throw new Error("Could not find form data (is the form public?)");
  const data = JSON.parse(m[1]) as any[];

  const items: any[] = data?.[1]?.[1] ?? [];
  const title: string = data?.[1]?.[8] || data?.[3] || "";
  const fields: FormField[] = [];
  let pageCount = 1;
  let hasFile = false;

  for (const it of items) {
    const typeId = it?.[3];
    if (typeId === 8) { pageCount++; continue; }           // section break
    const type = TYPE[typeId] ?? "unsupported";
    if (type === "file") hasFile = true;
    const subs: any[] = Array.isArray(it?.[4]) ? it[4] : [];
    for (const sub of subs) {
      const id = sub?.[0];
      if (id == null) continue;
      const rowLabel = type === "grid" && sub?.[3]?.[0] ? ` [${sub[3][0]}]` : "";
      fields.push({
        entry: `entry.${id}`,
        label: String(it?.[1] ?? "") + rowLabel,
        description: String(it?.[2] ?? ""),
        type,
        required: sub?.[2] === 1,
        options: Array.isArray(sub?.[1]) ? sub[1].map((o: any) => String(o?.[0] ?? "")).filter(Boolean) : [],
      });
    }
  }
  return { publicId, title, fields, pageCount, needsSignIn: hasFile };
}

export async function fetchForm(url: string): Promise<ParsedForm> {
  const publicId = parseFormUrl(url);
  const res = await fetch(`https://docs.google.com/forms/d/e/${publicId}/viewform`, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Form fetch failed: HTTP ${res.status}`);
  const finalHost = new URL(res.url).hostname;
  const html = await res.text();
  if (finalHost !== "docs.google.com") return { publicId, title: "", fields: [], pageCount: 1, needsSignIn: true };
  return parseFormHtml(html, publicId);
}

/** Prefilled link for the sign-in fallback. Values go to the user's own browser only. */
export function prefilledLink(publicId: string, values: Record<string, string>): string {
  const q = new URLSearchParams({ usp: "pp_url", ...values });
  return `https://docs.google.com/forms/d/e/${publicId}/viewform?${q}`;
}
