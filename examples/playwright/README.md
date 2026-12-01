# Evaluate recorded browser interactions

A local print-proof fixture has three controls to set the color mode, generate a proof and approve it. The comparison contains browser-recorded clicks and observed DOM state from three runs of that fixture. The reference chooses grayscale, generates a proof and approves it. One candidate takes a detour and recovers. The other completes the same number of clicks as the reference and approves a color proof.

Import [comparison.json](comparison.json) in the browser or run:

```sh
node cli.mjs examples/playwright/comparison.json
```

### Recreate the fixture

From the repository root, run the following in a Python environment with Playwright. The optional environment variable `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects an existing Chromium executable.

```sh
python -m pip install playwright
python -m playwright install chromium
python examples/playwright/record.py recordings
python adapters/playwright.py examples/playwright/mapping.json recordings/reference.zip recordings/detour.zip recordings/wrong-mode.zip --out replay.json
node cli.mjs replay.json
```

### Bring a recording

The standard-library converter reads `trace.trace` in a Playwright context tracing ZIP (format version 9). Start tracing after opening one page. Record sequential frame clicks and explicit `locator.text_content()` observations after the clicks. Declare selectors, output labels and accepted observation values in the mapping. The converter pairs before/after records by call ID and assigns observations to the preceding completed click. Unmapped frame operations, overlapping operations, multiple pages and unexpected values fail explicitly. A missing observation remains absent.

The adapter emits the declared action labels and state values. ZIP archives can contain additional browser metadata and are local inputs. The published fixture contains normalized data from a script-driven browser run. It measures agreement and goal completion for that fixture. [Playwright tracing](https://playwright.dev/python/docs/api/class-tracing)
