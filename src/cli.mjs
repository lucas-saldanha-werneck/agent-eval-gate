#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { runAll, compare, renderMarkdown } from "./gate.mjs";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const [casesPath, basePath, candPath] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!casesPath || !basePath || !candPath) {
  console.error("usage: agent-eval-gate <cases.json> <baseline-traces.json> <candidate-traces.json> [--out report.md]");
  process.exit(2);
}
const load = (p) => JSON.parse(readFileSync(p, "utf8"));
const cases = load(casesPath);
const baseline = runAll(cases, load(basePath));
const candidate = runAll(cases, load(candPath));
const cmp = compare(baseline, candidate);
const md = renderMarkdown(cmp, candidate);
console.log(md);
if (flag("--out")) writeFileSync(flag("--out"), md + "\n");
process.exit(cmp.ok ? 0 : 1);
