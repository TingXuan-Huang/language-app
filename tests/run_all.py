"""Run every test without extra packages:  python tests/run_all.py"""

import importlib
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))


def run_module(module):
    """Call each test_ function of a module; return how many failed."""
    failed = 0
    for name in sorted(vars(module)):
        if not name.startswith("test_"):
            continue
        try:
            getattr(module, name)()
            print(f"  ok    {name}")
        except Exception:
            failed += 1
            print(f"  FAIL  {name}")
            traceback.print_exc()
    return failed


if __name__ == "__main__":
    total_failed = 0
    for path in sorted(Path(__file__).parent.glob("test_*.py")):
        print(path.name)
        total_failed += run_module(importlib.import_module(path.stem))
    print("ALL PASSED" if total_failed == 0 else f"{total_failed} FAILED")
    sys.exit(1 if total_failed else 0)
