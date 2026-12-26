import assert from "node:assert/strict";
import test from "node:test";
import { runnerImport } from "vite";

const store = new Map();
globalThis.sessionStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
const at = (pathname, hash = "") => { window.location = { pathname, hash }; };
globalThis.window = { history: { replaceState: (_state, _title, url) => at(...url.split(/(?=#)/)) } };
const { forgetPlace, keepPlace, returnedImport, returnToPlace, setOpenImport } = (await runnerImport("./src/user/place.ts", { configFile: false })).module;
const search = "#q=citation+intent&flow=topic";

test("a sign-in comes back to the same search and paper, once", () => {
  at("/", search);
  assert.equal(keepPlace("42"), true);
  at("/");
  returnToPlace();
  assert.deepEqual(window.location, { pathname: "/", hash: `${search}&paper=42` });
  assert.equal(store.size, 0);
});

test("a place is forgotten on any other page, after a cancelled sign-in and when it is old", (t) => {
  at("/", search);
  keepPlace();
  at("/", "#q=another");
  returnToPlace();
  assert.equal(window.location.hash, "#q=another");
  assert.equal(store.size, 0);
  keepPlace();
  forgetPlace();
  assert.equal(store.size, 0);
  keepPlace();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 11 * 60 * 1000 });
  at("/");
  returnToPlace();
  assert.equal(window.location.hash, "");
});

test("a finished import comes back without the file's text, and a running one is reported as lost", () => {
  const row = { title: "A", authors: "", entry: { type: "book", key: "a", line: 1, fields: { abstract: "private" } } };
  at("/library/");
  setOpenImport({ name: "a.bib", rows: [row], problems: [], done: false });
  assert.equal(keepPlace(), false);
  setOpenImport({ name: "a.bib", rows: [row], problems: [], done: true });
  assert.equal(keepPlace("42"), true);
  assert.doesNotMatch([...store.values()].join(), /private|paper=/);
  returnToPlace();
  assert.equal(window.location.pathname, "/library/");
  assert.equal(returnedImport().rows[0].entry.key, "a");
});

test("a damaged or older record is removed and the page starts as usual", () => {
  setOpenImport(undefined);
  const place = { until: Date.now() + 60_000, url: `/${search}` };
  const done = { name: "a.bib", rows: [], problems: [], done: true };
  const row = { title: "A", authors: "", entry: { key: "a" } };
  for (const kept of [
    "{", "null", "7", { ...place, until: undefined }, { ...place, until: "soon" }, { ...place, url: 7 },
    ...[{}, { ...done, rows: {} }, { ...done, rows: [null] }, { ...done, rows: [{ ...row, title: {} }] }, { ...done, problems: [{}] },
      { ...done, rows: [{ ...row, result: { status: "matched", papers: [] } }] }].map((bad) => ({ ...place, import: bad })),
  ]) {
    at("/");
    store.set("ok-sign-in", typeof kept === "string" ? kept : JSON.stringify(kept));
    returnToPlace();
    assert.deepEqual([window.location.hash, returnedImport(), store.size], ["", undefined, 0], JSON.stringify(kept));
  }
});
