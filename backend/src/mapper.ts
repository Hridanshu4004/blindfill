// Map Google Form fields to profile KEY NAMES with Claude.
// Privacy rule: Claude receives field labels/options and profile key names only. Never values.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { FormField } from "./formParser.js";

const client = new Anthropic();

const MappingSchema = z.object({
  mappings: z.array(z.object({
    entry: z.string().describe("the field's entry id, e.g. entry.123"),
    key: z.string().describe("one profile key name from the list"),
  })),
  unmapped: z.array(z.string()).describe("entry ids no profile key fits; the user will answer these"),
});

export type Mapping = z.infer<typeof MappingSchema>;

const SYSTEM = `You map Google Form questions to a student's profile keys.
You see question labels and the NAMES of profile keys, never their values.
Map a question only when a key clearly holds the answer as-is (e.g. "CGPA (out of 10)" -> cgpa,
"Roll Number" -> roll_no). If the question needs a choice, opinion, consent, a different format
or unit than the key implies, or anything you are unsure about, put it in unmapped. Every entry
must appear exactly once, in mappings or unmapped. Use only keys from the list.`;

export async function mapFields(fields: FormField[], profileKeys: string[]): Promise<Mapping> {
  const mappable = fields.filter((f) => ["short", "paragraph", "date", "dropdown", "choice"].includes(f.type));
  const questions = mappable.map((f) => ({
    entry: f.entry, label: f.label, description: f.description || undefined, type: f.type,
    options: f.options.length ? f.options : undefined,
  }));

  const res = await client.beta.messages.parse({
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // on a policy decline, the API retries on a fallback model
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "low", format: zodOutputFormat(MappingSchema) },
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Profile keys: ${JSON.stringify(profileKeys)}\n\nQuestions: ${JSON.stringify(questions)}`,
    }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("mapping failed");

  // Never trust model output: keep only real entries and real keys; everything else is unmapped.
  const entries = new Set(fields.map((f) => f.entry));
  const keys = new Set(profileKeys);
  const seen = new Set<string>();
  const mappings = res.parsed_output.mappings.filter((m) => {
    const ok = entries.has(m.entry) && keys.has(m.key) && !seen.has(m.entry);
    if (ok) seen.add(m.entry);
    return ok;
  });
  const unmapped = fields.map((f) => f.entry).filter((e) => !seen.has(e));
  return { mappings, unmapped };
}
