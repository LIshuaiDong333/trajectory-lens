# Trajectory Lens

Inspect *how* a GUI agent reached a goal. Trajectory Lens aligns a candidate's action sequence with a reference and checks ordered milestones against the observed state at each step. A keyboard shortcut can reach every milestone while following a very different path from a pointer-based reference.

[Inspect the recorded print proof in Trajectory Lens](https://lishuaidong333.github.io/trajectory-lens/?example=recording) · [Project index](https://github.com/LIshuaiDong333)

[Example input](examples/report-export.json) · [Browser recording and adapter](examples/playwright/README.md)

![Recorded print-proof run showing two extra actions, three completed milestones and a 60% path similarity.](preview.png)

## Reproduce an evaluation

### Evidence blackout · project-original extension

[Inspect the recording's shortest observation gaps](https://lishuaidong333.github.io/trajectory-lens/?example=recording#evidence-blackout). Choose a milestone in a candidate run. The audit finds every shortest consecutive interval of missing state snapshots that would erase ordered support for that milestone. The actions stay visible at their original indices. A lost prerequisite can invalidate later evidence even when the final snapshot still shows the intended state. Results describe the support available in the recording, rather than rerunning the GUI.

In the **detour** recording, hiding step 3, 4, or 5 individually breaks the **approve** milestone. At steps 3 and 4, the approval state remains visible later, but the prerequisite chain can no longer establish the required ordering. Hiding step 5 removes the only observation of the approved state. Runs with an already-unmet milestone and milestones supported entirely by actions get separate outcomes.

```sh
node cli.mjs examples/playwright/comparison.json --candidate detour --goal approve
```

Open `index.html` directly in a browser. Choose a bundle and a candidate, then select an alignment cell to inspect its action pair, pointer displacement and cost. Use **Edit / import JSON** to load a bundle. **Export report** downloads the full alignment and evidence records. The three built-in synthetic tasks cover report export, image collection and chart styling. The hosted evaluator also offers **Recorded print proof**, a captured Playwright session. When opening the app directly from disk, import [comparison.json](examples/playwright/comparison.json) to inspect that recording.

The CLI runs the same evaluator with Node.js 20+ and zero package dependencies.

```sh
node cli.mjs examples/report-export.json
node cli.mjs examples/report-export.json --out report.json
node --test core.test.cjs cli.test.cjs
```

The first command writes JSON to standard output. The second creates a new report file. For scripted evaluation, call `require("./core.js").evaluate(bundle)`. For recorded browser actions, see the [Playwright adapter](adapters/playwright.py) and [worked example](examples/playwright/README.md).

## A baseline you can reproduce

Run the example above. The export task requires opening the dialog, choosing a format and a destination in either order, then saving the report.

| Candidate | Milestones | Edit cost | Path similarity |
| --- | ---: | ---: | ---: |
| Pointer detour | 4 / 4 | 1.0071 | 79.86% |
| Keyboard path | 4 / 4 | 3.0001 | 25.00% |
| Premature save | 3 / 4 | 1.0490 | 73.77% |

The keyboard path completes the task. The premature save looks more like the reference, but save evidence appears before the destination is available. Its report distinguishes an out-of-order observation from an unseen milestone.

## Bundle format

A bundle contains one task, one reference, one or more candidate runs and a directed acyclic graph of milestones. Both sides of each comparison use the same step format.

```json
{
  "version": 1,
  "title": "Open a dialog",
  "reference": [
    {"action":{"type":"click","target":"Export","x":0.80,"y":0.12},"state":{"dialog":"export"}}
  ],
  "candidates": [
    {"id":"keys","steps":[{"action":{"type":"key","value":"Ctrl+E"},"state":{"dialog":"export"}}]}
  ],
  "milestones": [
    {"id":"open","label":"Open export dialog","after":[],"match":{"state":{"dialog":"export"}}}
  ]
}
```

- **Action.** Supported types are `click`, `type`, `key`, `scroll`, `wait` and `navigate`. Optional `target` and `value` are strings. Optional `x` and `y` are paired viewport coordinates in [0, 1], with origin at the top left.
- **State.** Each step may provide a flat map of observed facts **after** the action. Values are strings, finite numbers, booleans or null. An absent field provides no evidence. State does not carry forward from another step.
- **Predicate.** `match` accepts one or both of `state` and `action`. Each specified field must exactly equal its counterpart at the same step. Extra observed fields are allowed. The earliest qualifying observation after all prerequisites is recorded. Independent milestones may use the same step. Prerequisites require a strictly earlier step.
- **Limits.** A bundle supports 1–16 candidates, 0–256 steps per sequence and 1–64 milestones. IDs are unique within their respective groups. The browser file picker accepts up to 2 MiB.

## Alignment model

A global minimum-cost sequence alignment compares actions in order. With `D[0,j]=j` and `D[i,0]=i`, each cell takes the minimum of:

```text
D[i-1,j-1] + action_cost(reference[i], candidate[j])
D[i-1,j]   + 1        # reference action missing
D[i,j-1]   + 1        # additional candidate action
```

An action type change costs 1. Within one action type, costs add: 0.45 for a target change, 0.30 for a value change, and 0.25 times the normalized pointer displacement (Euclidean distance divided by √2). Coordinates present on only one side cost 0.25. Missing coordinates on both sides cost zero. These fixed weights are modeling choices.

Backtracking returns one optimal script. Ties prefer a paired action, then a missing action, then an extra action. The algorithm uses two floating-point score rows and a one-byte backpointer per cell. Time and backpointer space are O(reference steps × candidate steps). Similarity is `1 − cost / max(sequence lengths)`, with two empty traces scoring 1.

## Reading the report

- `runs[].alignment.operations` lists the one-based indices, edit type, local cost and reasons for each pair or gap.
- `runs[].milestones` gives the first raw evidence step and the first admissible step. The status is `met`, `out-of-order` or `unseen`. `referenceMilestones` applies the same rules to the supplied reference.
- `summary` gives the number of completed runs, arithmetic means of candidate coverage and similarity, and the number of runs reaching each milestone. Completion requires every milestone, including parallel branches.

Scores describe the supplied events and predicates. Incorrect or missing observations affect the outcome; later reversals do not revoke an already reached milestone. Viewport changes can shift pointer scores. Extra clicks may be harmless, and alternate successful paths can have low similarity. Interpret action agreement together with task-specific evidence.

For research context, OSWorld uses task-specific execution-based checks in real computer environments. Trajectory Lens analyzes supplied event logs and defines its own offline metrics. [OSWorld project and paper](https://os-world.github.io/)

