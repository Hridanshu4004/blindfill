// Offline test of the FB_PUBLIC_LOAD_DATA_ parser with a synthetic blob (shape as seen on public forms).
import assert from "node:assert/strict";
import { parseFormHtml, parseFormUrl, prefilledLink } from "../src/formParser.js";

const items = [
  [1, "Full Name", null, 0, [[111, null, 1]]],
  [2, "CGPA", "out of 10", 0, [[222, null, 1]]],
  [3, "Page 2", null, 8],
  [4, "Branch", null, 2, [[333, [["CSE"], ["ECE"]], 0]]],
  [5, "Resume", null, 13, [[444, null, 0]]],
];
const blob = [null, [null, items, null, null, null, null, null, null, "Placement Drive"], "/forms", "Placement Drive"];
const html = `<script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify(blob)};</script>`;

const f = parseFormHtml(html, "1FAIpQLSdExampleFormId_abc-123");
assert.equal(f.title, "Placement Drive");
assert.equal(f.pageCount, 2);
assert.equal(f.needsSignIn, true); // file upload present
assert.deepEqual(f.fields.map((x) => [x.entry, x.type, x.required]), [
  ["entry.111", "short", true], ["entry.222", "short", true], ["entry.333", "choice", false], ["entry.444", "file", false],
]);
assert.deepEqual(f.fields[2].options, ["CSE", "ECE"]);

assert.equal(parseFormUrl("https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormId_abc-123/viewform?usp=sf_link"), "1FAIpQLSdExampleFormId_abc-123");
for (const bad of ["https://evil.com/forms/d/e/1FAIpQLSdExampleFormId_abc-123/viewform", "http://docs.google.com/forms/d/e/1FAIpQLSdExampleFormId_abc-123/viewform", "https://docs.google.com.evil.com/forms/d/e/x/viewform"])
  assert.throws(() => parseFormUrl(bad));
assert.ok(prefilledLink("abcdefghijklmnopqrstu", { "entry.1": "A B" }).endsWith("viewform?usp=pp_url&entry.1=A+B"));
console.log("formParser: all checks passed");
