// Core logic: check recorded agent runs against expectations, compare two runs.

/** Return true when `needle` appears in `hay` in order (not necessarily adjacent). */
export function isSubsequence(needle, hay) {
  let i = 0;
  for (const x of hay) if (i < needle.length && x === needle[i]) i++;
  return i === needle.length;
}

/** Longest run of identical consecutive tool calls (same name and same args). */
export function longestRepeat(calls) {
  let best = 0, run = 0, prev = null;
  for (const c of calls) {
    const key = JSON.stringify([c.name, c.args ?? null]);
    run = key === prev ? run + 1 : 1;
    prev = key;
    if (run > best) best = run;
  }
  return best;
}

/** Check one trace against one case. Returns { id, pass, failures[], toolCalls, tokens }. */
export function checkCase(testCase, trace) {
  const failures = [];
  const e = testCase.expect ?? {};
  if (!trace) return { id: testCase.id, pass: false, failures: ["no trace recorded"], toolCalls: 0, tokens: 0 };
  const calls = trace.tool_calls ?? [];
  const names = calls.map((c) => c.name);

  if (e.tools_in_order && !isSubsequence(e.tools_in_order, names))
    failures.push(`expected tools in order [${e.tools_in_order.join(", ")}], got [${names.join(", ")}]`);
  for (const f of e.tools_forbidden ?? [])
    if (names.includes(f)) failures.push(`forbidden tool called: ${f}`);
  if (e.max_tool_calls != null && calls.length > e.max_tool_calls)
    failures.push(`${calls.length} tool calls, limit ${e.max_tool_calls}`);
  const maxRepeat = e.max_identical_repeats ?? 2;
  const rep = longestRepeat(calls);
  if (rep > maxRepeat) failures.push(`same tool call repeated ${rep} times in a row (limit ${maxRepeat}): possible loop`);
  const final = (trace.final ?? "").toLowerCase();
  for (const s of e.final_contains ?? [])
    if (!final.includes(String(s).toLowerCase())) failures.push(`final answer missing "${s}"`);
  if (e.max_tokens != null && (trace.tokens ?? 0) > e.max_tokens)
    failures.push(`${trace.tokens} tokens, limit ${e.max_tokens}`);

  return { id: testCase.id, pass: failures.length === 0, failures, toolCalls: calls.length, tokens: trace.tokens ?? 0 };
}

/** Run all cases against a set of traces (array of {id, ...}). */
export function runAll(cases, traces) {
  const byId = new Map(traces.map((t) => [t.id, t]));
  return cases.map((c) => checkCase(c, byId.get(c.id)));
}

/** Compare baseline and candidate results. */
export function compare(baseline, candidate, { maxTokenGrowth = 0.25 } = {}) {
  const base = new Map(baseline.map((r) => [r.id, r]));
  const regressions = [], fixes = [], costWarnings = [];
  for (const c of candidate) {
    const b = base.get(c.id);
    if (!b) continue;
    if (b.pass && !c.pass) regressions.push({ id: c.id, failures: c.failures });
    if (!b.pass && c.pass) fixes.push({ id: c.id });
    if (b.tokens > 0 && c.tokens > b.tokens * (1 + maxTokenGrowth))
      costWarnings.push({ id: c.id, from: b.tokens, to: c.tokens });
  }
  const rate = (rs) => (rs.length ? rs.filter((r) => r.pass).length / rs.length : 1);
  return {
    baselineRate: rate(baseline), candidateRate: rate(candidate),
    regressions, fixes, costWarnings,
    ok: regressions.length === 0,
  };
}

export function renderMarkdown(cmp, candidate) {
  const pct = (x) => `${(x * 100).toFixed(0)}%`;
  const L = [`# Agent eval gate`, ``,
    `Pass rate: baseline ${pct(cmp.baselineRate)} -> candidate ${pct(cmp.candidateRate)}`,
    `Result: **${cmp.ok ? "PASS" : "FAIL"}** (${cmp.regressions.length} regression(s), ${cmp.fixes.length} fix(es))`, ``];
  if (cmp.regressions.length) {
    L.push(`## Regressions`);
    for (const r of cmp.regressions) { L.push(`- \`${r.id}\``); for (const f of r.failures) L.push(`  - ${f}`); }
    L.push(``);
  }
  if (cmp.fixes.length) L.push(`## Fixed`, ...cmp.fixes.map((f) => `- \`${f.id}\``), ``);
  if (cmp.costWarnings.length) {
    L.push(`## Token growth warnings (not a failure)`);
    for (const w of cmp.costWarnings) L.push(`- \`${w.id}\`: ${w.from} -> ${w.to}`);
    L.push(``);
  }
  const still = candidate.filter((r) => !r.pass && !cmp.regressions.find((x) => x.id === r.id));
  if (still.length) L.push(`## Still failing (also failed in baseline)`, ...still.map((r) => `- \`${r.id}\``), ``);
  return L.join("\n");
}
