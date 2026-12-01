"""Convert sequential Playwright context traces into a Trajectory Lens comparison."""
import argparse
import json
import zipfile
from pathlib import Path


def extract_steps(events, spec):
    """Use completed clicks and textContent observations from a single-page trace."""
    steps = []
    pending = None
    pages = set()
    header = next(events, {})
    if header.get("type") != "context-options" or header.get("version") != 9:
        raise ValueError("Expected Playwright context trace format version 9.")
    for entry in events:
        kind = entry.get("type")
        if kind == "event" and entry.get("class") == "BrowserContext" and entry.get("method") == "page":
            pages.add(entry["params"]["pageId"])
            if len(pages) > 1:
                raise ValueError("Only single-page traces are supported.")
        if kind == "before" and entry.get("class") == "Frame":
            if pending is not None:
                raise ValueError("Overlapping frame calls cannot be attributed to one step.")
            method = entry["method"]
            selector = entry.get("params", {}).get("selector")
            if method == "click" and selector in spec["actions"]:
                pending = (entry["callId"], "click", spec["actions"][selector])
            elif method == "textContent" and selector in spec["observations"]:
                pending = (entry["callId"], "read", spec["observations"][selector])
            else:
                raise ValueError("An unmapped frame operation was recorded. Check the mapping.")
        elif kind == "after" and pending and entry.get("callId") == pending[0]:
            if entry.get("error"):
                raise ValueError("The recording contains a failed mapped operation.")
            _, operation, mapping = pending
            pending = None
            if operation == "click":
                steps.append({"action": {"type": "click", "target": mapping}, "state": {}})
            else:
                value = entry.get("result", {}).get("value")
                if not steps or value not in mapping["values"]:
                    raise ValueError("Unattributed observation or value outside the declared vocabulary.")
                steps[-1]["state"][mapping["key"]] = value
    if pending or not steps:
        raise ValueError("Incomplete or empty recording.")
    return steps


def read_archive(path, spec):
    with zipfile.ZipFile(path) as archive:
        info = archive.getinfo("trace.trace")
        if info.file_size > 24 * 1024 * 1024:
            raise ValueError("The context event stream exceeds 24 MiB.")
        with archive.open(info) as stream:
            return extract_steps((json.loads(line) for line in stream if line.strip()), spec)


def assemble(spec, reference, candidates):
    if len({p.stem for p in candidates}) != len(candidates):
        raise ValueError("Candidate file stems must be unique.")
    return {
        "version": 1,
        "title": spec["title"],
        "milestones": spec["milestones"],
        "reference": read_archive(reference, spec),
        "candidates": [
            {"id": p.stem, "label": p.stem.replace("-", " ").title(), "steps": read_archive(p, spec)}
            for p in candidates
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mapping", type=Path)
    parser.add_argument("reference", type=Path)
    parser.add_argument("candidates", type=Path, nargs="+")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = assemble(json.loads(args.mapping.read_text(encoding="utf-8-sig")), args.reference, args.candidates)
        args.out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except (ValueError, KeyError, zipfile.BadZipFile, OSError) as exc:
        parser.exit(1, f"Could not convert recording: {exc}\n")


if __name__ == "__main__":
    main()
