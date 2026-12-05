#!/usr/bin/env python3
"""Release gate for the contract: generates abi/leash.abi.json against the exact runner Studionet executes.

`genvm-lint validate` and `genvm-lint schema` (genvm-linter 0.11.0) can only unpack the old v0.2 `.tar` runners, while
GenVM v0.4 ships `.zip` runners. So the schema is produced the way the SDK itself does it: the runner's SDK is put on
the path, the contract module is imported with the WASI layer mocked, and `get_schema` reads the public interface.

    python3 scripts/abi.py                  writes abi/leash.abi.json and prints the method list
    python3 scripts/abi.py --check          also compares the file with the one on disk (CI: the ABI must be committed)
    GENVM_VERSION=v0.6.0-rc16 is the default runner; set the variable to try another one.
"""
import importlib.util
import json
import os
import sys
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
CONTRACT = ROOT / "contracts" / "leash.py"
# not under artifacts/: the test plugin empties that folder at the start of every run
OUT = ROOT / "abi" / "leash.abi.json"
RUNNER = os.environ.get("GENVM_VERSION", "v0.6.0-rc16")


def build() -> dict:
    os.environ["GENERATING_DOCS"] = "true"
    from gltest.direct.sdk_loader import setup_sdk_paths

    setup_sdk_paths(CONTRACT, RUNNER)
    sys.modules.setdefault("_genlayer_wasi", mock.MagicMock())
    spec = importlib.util.spec_from_file_location("_contract_leash_abi", CONTRACT)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    from genlayer._internal.get_schema import get_schema

    schema = get_schema(module.Leash)
    return json.loads(json.dumps(schema, default=str))


def main() -> int:
    schema = build()
    text = json.dumps(schema, indent=2, sort_keys=True) + "\n"
    methods = schema.get("methods", {})
    kinds = {}
    for name, meth in methods.items():
        kind = "view" if meth.get("readonly") else "write"
        kinds.setdefault(kind, []).append(name + ("*" if meth.get("payable") else ""))
    print(f"runner {RUNNER}: {len(methods)} public methods ({len(kinds.get('view', []))} views, {len(kinds.get('write', []))} writes; * = payable)")
    for kind in ("write", "view"):
        print(f"  {kind}: {', '.join(sorted(kinds.get(kind, [])))}")
    if "--check" in sys.argv:
        old = OUT.read_text() if OUT.exists() else ""
        if old != text:
            print("abi/leash.abi.json is out of date: run `python3 scripts/abi.py` and commit the result.", file=sys.stderr)
            return 1
        print("abi/leash.abi.json is up to date.")
        return 0
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(text)
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
