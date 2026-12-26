import assert from "node:assert/strict";
import test from "node:test";
import { runnerImport } from "vite";

const { parseBibtex } = (await runnerImport("./src/bibtex/parse.ts", { configFile: false })).module;
const { bibReference } = (await runnerImport("./src/bibtex/references.ts", { configFile: false })).module;

function read(fields) {
  return bibReference(parseBibtex(`@book{key, ${fields}}`).entries[0]);
}

test("only prose gets typographic dashes and editors stay local", () => {
  const row = read(String.raw`title={A--B}, editor={Smith, Jane}, doi={https://doi.org/10.1234/a--b\_c}`);
  assert.deepEqual(row.reference, { title: "A–B", doi: "10.1234/a--b_c" });
  assert.equal(read("url={https://arxiv.org/abs/a--b/1234567}").reference.arxiv, "a--b/1234567");
});

test("a Latin prefix cannot hide individual search terms in titles or names", () => {
  const row = read(`title={A${"漢".repeat(120)}}, author={B${"あ".repeat(120)}, Jane}`);
  assert.deepEqual(row.reference, { title: "A" + "漢".repeat(59), author: "B" + "あ".repeat(59) });
});
