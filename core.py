"""Glue between the window and the published logic. No Excel file is shown to the user:
the two tables the logic reads are written to a hidden working folder in the layout it expects."""
import os, json, shutil, tempfile, contextlib, io
from openpyxl import Workbook


def _hidden_workbook(path, inputs, assess, command):
    wb = Workbook()
    ws = wb.active
    ws.title = "Test Steps"
    ws["C1"] = 1
    sa = wb.create_sheet("Signal Addresses")
    sa.append(["IED name", "Signal Addresse"])
    sa.append([None, assess, "ASSESS", "Output1"])
    for i, addr in enumerate(inputs, start=1):
        sa.append([None, addr, "CONTROL", f"Input{i}"])
    if command:
        sa.append([None, command, "COMMAND", "Send1"])
    wb.save(path)


def generate(logic, inputs, assess, command, test_type, scd_file, out_path, log=None):
    """inputs: list of IEC 61850 addresses for Input1..InputN. test_type: 1 single point, 2 switchgear.
    out_path: full path of the JSON file to write. Returns the number of test steps."""
    import engine
    scd_file = os.path.abspath(scd_file)
    out_path = os.path.abspath(out_path)
    if not out_path.lower().endswith(".json"):
        out_path += ".json"
    name = os.path.basename(out_path)[:-5]
    work = tempfile.mkdtemp(prefix="itg_")
    old = os.getcwd()
    buf = io.StringIO()
    try:
        os.chdir(work)
        book = os.path.join(work, "signals.xlsx")
        _hidden_workbook(book, inputs, assess, command)
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(io.StringIO()):
            engine.run_truth_table(len(inputs), test_type, logic, book)
            engine.run_main(book, scd_file, name)
        shutil.move(os.path.join(work, name + ".json"), out_path)
    finally:
        os.chdir(old)
        if log is not None:
            log(buf.getvalue())
        shutil.rmtree(work, ignore_errors=True)
    with open(out_path) as f:
        return len(json.load(f)["testCases"][0]["testSteps"])


# ---------------------------------------------------------------- reading the logic file
import re
import xml.etree.ElementTree as ET

SUPPORTED_BLOCKS = ("AND", "OR", "XOR")
MAX_INPUTS = 10


def _quiet(fn, *a):
    with contextlib.redirect_stdout(io.StringIO()):
        return fn(*a)


def read_plc(path):
    """Reads a PLCopen XML export. Returns a dict with inputs, output, formula and the graph to draw."""
    import engine
    tree = engine.strip_namespace(ET.parse(path))
    pou = next((p for p in tree.getroot().findall(".//pou") if p.find(".//outVariable") is not None), None)
    if pou is None:
        raise ValueError("No program with an output was found in this file.")
    (blocks, in_vars, out_vars, block_inputs, out_connections,
     in_vars_dict, out_vars_dict, blocks_dict) = _quiet(engine.parse_pou, pou)
    if not out_connections:
        raise ValueError("The output of the logic is not connected.")
    in_elems = pou.findall(".//interface//inputVars//variable")
    out_elems = pou.findall(".//interface//outputVars//variable")
    names = [e.attrib["name"] for e in in_elems] or sorted(set(in_vars_dict.values()))
    if len(names) > MAX_INPUTS:
        raise ValueError(f"This logic has {len(names)} inputs. The tool handles up to {MAX_INPUTS}.")
    addr = {e.attrib["name"]: _quiet(engine.extract_61850_address, e) for e in in_elems}
    out_id, src = next(iter(out_connections.items()))
    out_name = out_vars_dict[out_id]
    out_addr = next((_quiet(engine.extract_61850_address, e) for e in out_elems if e.attrib["name"] == out_name), "")
    bad = sorted({t for t in blocks_dict.values() if t.upper() not in SUPPORTED_BLOCKS})
    formula = _quiet(engine.build_expression, src, in_vars_dict, blocks_dict, block_inputs)
    # the truth table code expects the names Input1..InputN
    for i, n in enumerate(names):
        formula = re.sub(rf"\b{re.escape(n)}\b", f"\0{i}\0", formula)
    for i in range(len(names)):
        formula = formula.replace(f"\0{i}\0", f"Input{i + 1}")
    return {
        "program": pou.attrib.get("name", ""),
        "inputs": [{"name": n, "address": addr.get(n, "")} for n in names],
        "output": {"name": out_name, "address": out_addr},
        "formula": formula, "unsupported": bad,
        "graph": {"in_ids": {k: v for k, v in in_vars_dict.items()}, "blocks": dict(blocks_dict),
                  "block_inputs": {k: list(v) for k, v in block_inputs.items()}, "out_src": src},
    }


def check_formula(formula, n):
    """Returns None when the formula can be worked out for n inputs, else a plain message."""
    import ast
    try:
        tree = ast.parse(formula, mode="eval")
    except Exception:
        return "The formula is not complete. Use Input names with and, or, not and brackets."
    allowed = {f"Input{i + 1}" for i in range(n)}
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id not in allowed:
            return f"The formula uses a name the tool does not know: {node.id}. Use Input1 to Input{n}."
        if not isinstance(node, (ast.Expression, ast.BoolOp, ast.UnaryOp, ast.BinOp, ast.Name, ast.Load,
                                 ast.And, ast.Or, ast.Not, ast.BitXor)):
            return "The formula can use Input names, and, or, not, ^ and brackets only."
    missing = sorted(allowed - {x.id for x in ast.walk(tree) if isinstance(x, ast.Name)}, key=lambda v: int(v[5:]))
    if missing:
        return "The formula does not use " + ", ".join(missing) + "."
    return None


def check_scd(scd_file, addresses, assess):
    """Returns (device under test, list of addresses missing from the SCD file)."""
    import engine
    root = _quiet(engine.get_root, scd_file)
    ns = _quiet(engine.get_namespaces, scd_file)
    dut = assess.split("/")[0]
    parent, ieds, scd_addresses = _quiet(engine.get_parent, root, ns, dut)
    missing = [a for a in addresses if a.split(".")[0] not in scd_addresses]
    return parent, missing
