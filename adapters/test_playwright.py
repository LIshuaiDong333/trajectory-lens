import importlib.util
import unittest
from pathlib import Path

module = importlib.util.spec_from_file_location("trace_adapter", Path(__file__).with_name("playwright.py"))
adapter = importlib.util.module_from_spec(module)
module.loader.exec_module(adapter)

HEADER = {"type": "context-options", "version": 9}
MAPPING = {"actions": {"#save": "save"}, "observations": {"#status": {"key": "status", "values": ["done"]}}}


def before(call, method, selector):
    return {"type": "before", "class": "Frame", "callId": call, "method": method, "params": {"selector": selector}}


class AdapterTest(unittest.TestCase):
    def test_pairs_events_and_reads_observed_state(self):
        events = [HEADER, before("a", "click", "#save"), {"type": "after", "callId": "a"},
                  before("b", "textContent", "#status"), {"type": "after", "callId": "unrelated"},
                  {"type": "after", "callId": "b", "result": {"value": "done"}}]
        self.assertEqual(adapter.extract_steps(iter(events), MAPPING),
                         [{"action": {"type": "click", "target": "save"}, "state": {"status": "done"}}])

    def test_unfinished_failed_overlapping_and_unknown_calls(self):
        click = before("a", "click", "#save")
        for tail in ([click], [click, {"type": "after", "callId": "a", "error": {"message": "Timeout"}}],
                     [click, before("b", "click", "#save")], [before("a", "fill", "#save")]):
            with self.subTest(tail=tail), self.assertRaises(ValueError):
                adapter.extract_steps(iter([HEADER, *tail]), MAPPING)

    def test_rejects_undeclared_state_and_wrong_version(self):
        with self.assertRaises(ValueError):
            adapter.extract_steps(iter([{"type": "context-options", "version": 0}]), MAPPING)
        with self.assertRaises(ValueError):
            adapter.extract_steps(iter([HEADER, before("a", "click", "#save"), {"type": "after", "callId": "a"},
                                        before("b", "textContent", "#status"),
                                        {"type": "after", "callId": "b", "result": {"value": "undeclared"}}]), MAPPING)


if __name__ == "__main__":
    unittest.main()
