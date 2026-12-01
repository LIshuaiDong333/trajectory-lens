"""Record bounded print-proof scenarios using a local, synthetic browser fixture."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

SCENARIOS = {
    "reference": ["gray", "proof", "approve"],
    "detour": ["color", "proof", "gray", "proof", "approve"],
    "wrong-mode": ["color", "proof", "approve"],
}
STATE = ["mode-state", "proof-state", "approval-state"]


def record(output):
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH"))
        for name, actions in SCENARIOS.items():
            with browser.new_context() as context:
                page = context.new_page()
                page.goto(Path(__file__).with_name("proof.html").resolve().as_uri())
                context.tracing.start(screenshots=False, snapshots=False, sources=False)
                for action in actions:
                    page.locator("#" + action).click()
                    for selector in STATE:
                        page.locator("#" + selector).text_content()
                context.tracing.stop(path=output / (name + ".zip"))
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    record(parser.parse_args().directory)
