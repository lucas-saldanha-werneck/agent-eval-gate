import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { isSubsequence, longestRepeat, checkCase, compare, runAll } from "../src/gate.mjs";

test("isSubsequence keeps order but allows gaps", () => {
  assert.ok(isSubsequence(["a", "c"], ["a", "b", "c"]));
  assert.ok(!isSubsequence(["c", "a"], ["a", "b", "c"]));
  assert.ok(isSubsequence([], ["a"]));
});

test("longestRepeat counts only identical consecutive calls", () => {
  const c = (n, a) => ({ name: n, args: a });
  assert.equal(longestRepeat([c("x", 1), c("x", 1), c("x", 1)]), 3);
  assert.equal(longestRepeat([c("x", 1), c("x", 2), c("x", 1)]), 1);
  assert.equal(longestRepeat([]), 0);
});

test("checkCase flags forbidden tool, wrong order, missing text, limits", () => {
  const r = checkCase(
    { id: "t", expect: { tools_in_order: ["a", "b"], tools_forbidden: ["z"], max_tool_calls: 2, final_contains: ["ok"], max_tokens: 10 } },
    { tool_calls: [{ name: "b" }, { name: "z" }, { name: "a" }], final: "nope", tokens: 50 });
  assert.equal(r.pass, false);
  assert.equal(r.failures.length, 5);
});

test("checkCase passes a clean trace and is case-insensitive on final text", () => {
  const r = checkCase({ id: "t", expect: { tools_in_order: ["a"], final_contains: ["DONE"] } },
    { tool_calls: [{ name: "a" }], final: "all done", tokens: 1 });
  assert.ok(r.pass);
});

test("missing trace is a failure, not a crash", () => {
  assert.equal(checkCase({ id: "t", expect: {} }, undefined).pass, false);
});

test("compare finds regressions, fixes and token growth", () => {
  const b = [{ id: "1", pass: true, tokens: 100 }, { id: "2", pass: false, tokens: 100 }, { id: "3", pass: true, tokens: 100 }];
  const c = [{ id: "1", pass: false, failures: ["x"], tokens: 100 }, { id: "2", pass: true, tokens: 100 }, { id: "3", pass: true, tokens: 200 }];
  const r = compare(b, c);
  assert.deepEqual(r.regressions.map((x) => x.id), ["1"]);
  assert.deepEqual(r.fixes.map((x) => x.id), ["2"]);
  assert.deepEqual(r.costWarnings.map((x) => x.id), ["3"]);
  assert.equal(r.ok, false);
});

test("runAll on bundled examples: baseline clean, candidate has 2 regressions", () => {
  const cases = JSON.parse(readFileSync("examples/cases.json", "utf8"));
  const base = runAll(cases, JSON.parse(readFileSync("examples/baseline.json", "utf8")));
  const cand = runAll(cases, JSON.parse(readFileSync("examples/candidate.json", "utf8")));
  assert.ok(base.every((r) => r.pass));
  const cmp = compare(base, cand);
  assert.deepEqual(cmp.regressions.map((r) => r.id).sort(), ["order-status", "unknown-sku"]);
});

test("CLI exits 1 on regressions and 0 when candidate equals baseline", () => {
  const bad = spawnSync("node", ["src/cli.mjs", "examples/cases.json", "examples/baseline.json", "examples/candidate.json"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /FAIL/);
  const ok = execFileSync("node", ["src/cli.mjs", "examples/cases.json", "examples/baseline.json", "examples/baseline.json"], { encoding: "utf8" });
  assert.match(ok, /PASS/);
});

test("CLI with missing args exits 2", () => {
  assert.equal(spawnSync("node", ["src/cli.mjs"]).status, 2);
});

