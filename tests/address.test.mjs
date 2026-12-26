import assert from "node:assert/strict";
import test from "node:test";
import { runnerImport } from "vite";

const { fragmentFromState, paperFromUrl, stateFromUrl, withPaper } = (await runnerImport("./src/search/params.ts", { configFile: false })).module;

test("a link names its paper next to the search, and older links still work", () => {
  const old = "#q=citation%20intent&flow=topic&offset=10";
  assert.equal(paperFromUrl(old), undefined);
  const link = withPaper(old, "42");
  assert.equal(paperFromUrl(link), "42");
  assert.deepEqual(stateFromUrl(link), stateFromUrl(old));
  assert.equal(withPaper(link, undefined), fragmentFromState(stateFromUrl(old)));
  assert.equal(paperFromUrl("#q=a&paper=../1"), undefined);
});
