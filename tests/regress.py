"""Proves the new route gives the same JSON as the published script, byte for byte.
Run from the repository root:  python tests/regress.py"""
import sys, os, subprocess, shutil, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT); import core
from openpyxl import load_workbook
SRC = os.path.join(ROOT, "legacy"); SCD = os.path.join(ROOT, "examples", "20240610_NUCBX1.scd")
TMP = tempfile.mkdtemp(prefix="regress_")
A = ["AA1D1Q01Q1QA1/CSWI1.Pos", "AA1D1Q01Q1QB2/CSWI1.Pos", "AA1D1Q05Q1CBSW/XCBR1.Pos.stVal",
     "AA1D1Q05Q1CBSW/XSWI1.Pos.stVal", "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal", "AA1D1Q05Q1CBSW/XSWI3.Pos.stVal"]
OUT = "AA1D1Q01Q1QB1/CILO1.EnaCls"; CMD = "AA1D1Q01Q1QB1/CSWI1.Pos"
cases = [("six_dpc", A, 2, "((Input3 and Input4 and Input5) or Input2) and Input1 and Input6", CMD),
         ("six_dpc_from_file", A, 2, core.read_plc(os.path.join(ROOT, "examples", "interlocking_FBD_61131-3.xml"))["formula"], CMD),
         ("three_dpc", A[:3], 2, "(Input1 or Input2) and not Input3", CMD),
         ("three_spc", A[:3], 1, "Input1 and (Input2 or Input3)", None),
         ("one_dpc", A[:1], 2, "not Input1", CMD),
         ("six_spc", A, 1, "Input1 or Input2 or Input3 or Input4 or Input5 or Input6", None)]
ok = True
for name, ins, tt, logic, cmd in cases:
    x = os.path.join(TMP, f"{name}.xlsx"); shutil.copy(os.path.join(SRC, "Example_test1.6.xlsx"), x)
    wb = load_workbook(x); sa = wb["Signal Addresses"]
    for r in range(2, sa.max_row + 1):
        for c in range(1, 5): sa.cell(r, c).value = None
    for c, v in enumerate(["AA1D1Q01Q1", OUT, "ASSESS", "Output1"], 1): sa.cell(2, c).value = v
    for i, a in enumerate(ins):
        sa.cell(3 + i, 2).value = a; sa.cell(3 + i, 3).value = "CONTROL"; sa.cell(3 + i, 4).value = f"Input{i + 1}"
    if cmd:
        sa.cell(13, 2).value = cmd; sa.cell(13, 3).value = "COMMAND"; sa.cell(13, 4).value = "Send1"
    wb.save(x)
    w = os.path.join(TMP, "old_" + name)
    r = subprocess.run([sys.executable, os.path.join(ROOT, "tests", "baseline.py"), SRC, w, x, SCD, name, str(len(ins)), str(tt), logic], capture_output=True, text=True)
    p_old = os.path.join(w, name + ".json"); p_new = os.path.join(TMP, "new", name + ".json"); os.makedirs(os.path.dirname(p_new), exist_ok=True)
    old = open(p_old, "rb").read() if os.path.exists(p_old) else None
    n = core.generate(logic, ins, OUT, cmd, tt, SCD, p_new); new = open(p_new, "rb").read()
    same = old is not None and old == new; ok &= same
    print(f"{name:18s} inputs={len(ins)} type={tt} steps={n} identical={same}")
    if old is None: print(r.stderr[-600:])
shutil.rmtree(TMP, ignore_errors=True)
print("ALL IDENTICAL" if ok else "DIFFERENCES FOUND"); sys.exit(0 if ok else 1)
