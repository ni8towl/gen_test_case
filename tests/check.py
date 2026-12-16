"""Checks the Python reference of the logic (tests/reference) against the reference test plans, byte for byte.
The page runs the modules in the folder engine, which tests/check.js checks against the same plans.
The plans in tests/expected were made by the earlier, Excel based version of the tool. Eleven were made again
when the first step began to follow the logic.
Run from the repository root:  python tests/check.py"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tests", "reference"))
import core, engine

SCD = os.path.join(ROOT, "examples", "20240610_NUCBX1.scd")
ok = True
for c in json.load(open(os.path.join(ROOT, "tests", "cases.json"))):
    text, steps, problems = core.make_plan(c["formula"], c["inputs"], c["assess"], c["command"], c["test_type"], SCD, c["name"])
    want = open(os.path.join(ROOT, "tests", "expected", c["name"] + ".json"), "rb").read().replace(b"\r\n", b"\n")
    same = text.encode() == want and not problems
    ok &= same
    print(f"{c['name']:22s} inputs={len(c['inputs']):2d} steps={steps:5d} {'identical' if same else 'DIFFERENT'}")
plc = core.read_plc(os.path.join(ROOT, "examples", "interlocking_FBD_61131-3.xml"))
same = plc["formula"] == "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)" and len(plc["inputs"]) == 6
ok &= same
print(f"{'logic file reader':22s} {'identical' if same else 'DIFFERENT'}")
print("ALL IDENTICAL" if ok else "DIFFERENCES FOUND")
sys.exit(0 if ok else 1)
