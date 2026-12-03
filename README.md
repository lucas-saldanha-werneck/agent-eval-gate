# agent-eval-gate

Independent demo, not affiliated with FullStack (cliente não diz).

A small command line tool that checks recorded LLM agent runs against simple expectations and fails a CI job when a change makes an agent worse. It is plain Node, no dependencies, and runs offline.

I wrote it after reading a Forward Deployed Engineer posting that asks for "prompt- and eval-level regression testing running in CI and gating releases". This is my own small take on that one idea.

## What it does

You give it three files:

1. `cases.json`: what each test case should look like. Which tools must be called, in which order. Which tools are forbidden. A limit on tool calls and tokens. Words the final answer must contain.
2. A baseline run: traces recorded from the version that works today.
3. A candidate run: traces recorded from the change you want to ship.

It checks both runs, then compares them. A case that passed in the baseline and fails in the candidate is a regression, and the command exits with code 1. It also flags a tool call repeated many times in a row with the same arguments, which is a common sign of an agent stuck in a loop. Big token growth is shown as a warning and never fails the gate.

A trace is plain JSON: `{ "id", "tool_calls": [{ "name", "args" }], "final", "tokens" }`. Any agent framework can export that.

## How to run

Needs Node 20 or newer.

```
node src/cli.mjs examples/cases.json examples/baseline.json examples/candidate.json
```

Add `--out report.md` to also write the report to a file. Exit codes: 0 pass, 1 regression, 2 bad usage.

Run the tests with `npm test`.

## Example output

The files in `examples/` are invented sample data about a pretend support agent. They are not real traces from any product. On that data the tool prints:

```
Pass rate: baseline 100% -> candidate 50%
Result: FAIL (2 regression(s), 0 fix(es))

Regressions
- order-status: 4 tool calls, limit 2; same tool call repeated 4 times in a row (possible loop)
- unknown-sku: final answer missing "not found"

Token growth warnings
- order-status: 500 -> 1700
```

In the sample, the loop in `order-status` also tripled the token count. The second regression is quieter: the agent stopped saying a SKU was missing and suggested another product. A check on the final answer catches that, and a check on tool calls alone would miss it.

## What was tested

- 9 offline tests with `node --test`, run in GitHub Actions on every push.
- Order checks, forbidden tools, limits, loop detection and text checks, each on small hand-made traces.
- The command line: exit code 1 on the sample regressions, 0 when baseline is compared with itself, 2 with no arguments.

## What was not tested

- Real agent traces. Every trace in this repo is invented.
- Large files. Everything is read into memory at once.
- Trace formats from specific frameworks. You have to convert them to the small JSON shape above.
- Checking meaning. Text checks are plain substring matches, so a good answer worded differently can fail. A model-based judge would fix that and would also add cost and noise, so I left it out.
- Argument values. The tool checks tool names and repeats, not whether the arguments were correct.

## License

MIT
