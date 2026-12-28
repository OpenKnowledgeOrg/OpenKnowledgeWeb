import assert from "node:assert/strict";
import test from "node:test";
import { runnerImport } from "vite";

const { Pace, readCollections, zotero, ZoteroError, ZoteroRun } = (await runnerImport("./tests/zotero.ts", { configFile: false })).module;

const row = (paper, state, version = 1) => ({ paper, note: false, state, key: `KEY${paper}`, version, title: null });
const NEXT = ["2026-01-01T00:00:00Z", "1"];

/** A server that answers with the next step of the script: a page, or an error. */
function sending(t, script) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const asked = [];
  const pace = new Pace(() => {});
  const run = new ZoteroRun(pace, async (after, approve) => {
    asked.push({ after, approve, at: Date.now() / 1000 });
    const step = script.shift();
    if (step instanceof Error) throw step;
    return { retry_after: 0, after: null, ...step };
  }, () => {});
  /** Lets time pass until the job is over. */
  async function finished(job) {
    let over = false;
    void job.then(() => { over = true; });
    for (let i = 0; i < 8000 && !over; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      if (!over) t.mock.timers.tick(1000);
    }
    assert.ok(over);
  }
  return { asked, pace, run, finished };
}

test("waits as long as asked, repeats the same page and counts it once", async (t) => {
  const { asked, run, finished } = sending(t, [
    { data: [row("1", "confirmed")], after: NEXT, retry_after: 600 },
    new ZoteroError("zotero_backoff", 90),
    { data: [row("2", "confirmed"), row("3", "locked")] },
    { data: [row("2", "present"), row("3", "confirmed")] },
  ]);
  await finished(run.resume());
  assert.ok(asked[1].at - asked[0].at >= 600);
  assert.ok(asked[2].at - asked[1].at >= 90);
  assert.deepEqual(asked.map((a) => a.after), [null, NEXT, NEXT, NEXT]);
  assert.deepEqual(run.results.map((r) => r.state), ["confirmed", "confirmed", "confirmed"]);
  assert.ok(run.done);
});

test("stops after three repeats and goes on from there", async (t) => {
  const lost = () => new ZoteroError("network");
  const { asked, run, finished } = sending(t, [lost(), lost(), lost(), lost(), { data: [row("1", "present")] }]);
  await finished(run.resume());
  assert.equal(asked.length, 4);
  assert.equal(run.error.code, "network");
  assert.ok(!run.done);
  await finished(run.resume());
  assert.ok(run.done && !run.error);
});

test("a pause ends a wait and nothing is sent before the time is up", async (t) => {
  const { asked, pace, run, finished } = sending(t, [
    { data: [row("1", "confirmed")], after: NEXT, retry_after: 3600 },
    { data: [] },
  ]);
  const job = run.resume();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(pace.waiting);
  pace.halt();
  await job;
  assert.ok(!run.active && !run.done && asked.length === 1);
  await finished(run.resume());
  assert.ok(run.done && asked[1].at - asked[0].at >= 3600);
});

test("an approval goes with its own page only, and not again after a lost answer", async (t) => {
  const { asked, run, finished } = sending(t, [
    { data: [row("1", "uncertain", 7)], after: NEXT },
    { data: [row("2", "ask_add", 8)] },
    new ZoteroError("rate_limited", 1),
    new ZoteroError("zotero_timeout"),
    { data: [row("1", "uncertain", 9)], after: NEXT },
    { data: [row("1", "present", 9)], after: NEXT },
  ]);
  await finished(run.resume());
  assert.ok(run.complete && !run.done);
  const first = run.results.filter((r) => r.paper === "1");
  await finished(run.approve(first, "adopt"));
  const approval = [{ key: "KEY1", version: 7, action: "adopt" }];
  assert.deepEqual(asked.slice(2).map((a) => a.approve), [approval, approval, []]);
  assert.ok(asked.slice(2).every((a) => a.after === null));
  assert.equal(run.results.find((r) => r.paper === "1").version, 9);
  await finished(run.approve(run.results.filter((r) => r.paper === "1"), "adopt"));
  assert.ok(!run.done);
});

test("an open paper that moved off its page is found on the next one", async (t) => {
  const { asked, run, finished } = sending(t, [
    { data: [row("1", "present"), row("2", "uncertain", 3)], after: ["t", "2"] },
    { data: [row("3", "present")] },
    // Another tab added paper 9 at the start.
    { data: [row("9", "confirmed"), row("1", "present")], after: ["t", "1"] },
    { data: [row("2", "uncertain", 3), row("3", "present")] },
  ]);
  await finished(run.resume());
  await finished(run.recheck());
  assert.deepEqual(asked.map((a) => a.after), [null, ["t", "2"], null, ["t", "1"]]);
  assert.ok(run.complete && !run.done);
  assert.equal(run.results.find((r) => r.paper === "2").state, "uncertain");
  assert.equal(run.results.length, 4);
});

test("an open paper that left the list is said to be gone, not done", async (t) => {
  const { asked, run, finished } = sending(t, [
    { data: [row("1", "uncertain"), row("2", "present")] },
    { data: [row("2", "present")] },
  ]);
  await finished(run.resume());
  await finished(run.recheck());
  assert.equal(run.results.find((r) => r.paper === "1").state, "gone");
  assert.ok(!run.done);
  await finished(run.recheck());
  assert.equal(asked.length, 2);
});

test("an unclear answer is read again before anyone is asked", async (t) => {
  const { asked, run, finished } = sending(t, [{ data: [row("1", "uncertain", null)] }, { data: [row("1", "uncertain", 5)] }]);
  await finished(run.resume());
  assert.equal(asked.length, 2);
  assert.deepEqual([run.results[0].state, run.results[0].version], ["uncertain", 5]);
});

test("collections of two connections are never mixed", async () => {
  const page = (connection, name, next_start) => ({ connection, data: [{ key: name, name }], next_start, retry_after: 0 });
  const reading = (script) => readCollections(new Pace(() => {}), async (start) => { asked.push(start); return script.shift(); });
  let asked = [];
  const { page: last, list } = await reading([page("a", "A1", 100), page("b", "B2", null), page("b", "B1", 100), page("b", "B2", null)]);
  assert.deepEqual([asked, last.connection, list.map((c) => c.name)], [[0, 100, 0, 100], "b", ["B1", "B2"]]);
  asked = [];
  await assert.rejects(reading(["a", "b", "c", "d", "e", "f"].map((c, i) => page(c, c, i % 2 ? null : 100))), { code: "zotero_busy" });
  assert.equal(asked.length, 6);
});

test("an error names the connection that failed", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ code: "zotero_reconnect", connection: "a" }, { status: 409 }));
  await assert.rejects(zotero.collections({ csrf: "x" }, 0), { code: "zotero_reconnect", connection: "a" });
});
