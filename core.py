"""Glue between the window (or the web page) and the logic in engine.py."""
import os
import re
import xml.etree.ElementTree as ET
import engine
from engine import MAX_INPUTS, PlanError, check_formula  # noqa: F401  (used by the window)

SUPPORTED_BLOCKS = ("AND", "OR", "XOR")


def read_plc(path):
    """Reads a PLCopen XML export. Returns the inputs, the output, the formula and the graph to draw."""
    tree = engine.strip_namespace(ET.parse(path))
    pou = next((p for p in tree.getroot().findall(".//pou") if p.find(".//outVariable") is not None), None)
    if pou is None:
        raise ValueError("No program with an output was found in this file.")
    (blocks, in_vars, out_vars, block_inputs, out_connections,
     in_vars_dict, out_vars_dict, blocks_dict) = engine.parse_pou(pou)
    if not out_connections:
        raise ValueError("The output of the logic is not connected.")
    in_elems = pou.findall(".//interface//inputVars//variable")
    out_elems = pou.findall(".//interface//outputVars//variable")
    names = [e.attrib["name"] for e in in_elems] or sorted(set(in_vars_dict.values()))
    if len(names) > MAX_INPUTS:
        raise ValueError(f"This logic has {len(names)} inputs. The tool handles up to {MAX_INPUTS}.")
    addr = {e.attrib["name"]: engine.extract_61850_address(e) for e in in_elems}
    out_id, src = next(iter(out_connections.items()))
    out_name = out_vars_dict[out_id]
    out_addr = next((engine.extract_61850_address(e) for e in out_elems if e.attrib["name"] == out_name), "")
    bad = sorted({t for t in blocks_dict.values() if t.upper() not in SUPPORTED_BLOCKS})
    formula = engine.build_expression(src, in_vars_dict, blocks_dict, block_inputs)
    # the logic expects the names Input1..InputN
    for i, n in enumerate(names):
        formula = re.sub(rf"\b{re.escape(n)}\b", f"\0{i}\0", formula)
    for i in range(len(names)):
        formula = formula.replace(f"\0{i}\0", f"Input{i + 1}")
    return {
        "program": pou.attrib.get("name", ""),
        "inputs": [{"name": n, "address": addr.get(n, "")} for n in names],
        "output": {"name": out_name, "address": out_addr},
        "formula": formula, "unsupported": bad,
        "graph": {"in_ids": dict(in_vars_dict), "blocks": dict(blocks_dict),
                  "block_inputs": {k: [list(x) for x in v] for k, v in block_inputs.items()}, "out_src": src},
    }


def check_scd(scd_file, addresses, assess):
    """Returns (device under test, list of addresses missing from the SCD file)."""
    ieds, nodes = engine.read_scd(scd_file)
    return engine.find_device(ieds, assess), engine.missing_signals(nodes, addresses)


def check_signals(scd_file, signals):
    """One result for each (name, address): {"name", "address", "ok", "problem"}. scd_file may be None."""
    return engine.check_signals(scd_file, [tuple(x) for x in signals])


def make_plan(formula, inputs, assess, command, test_type, scd_file, name):
    """Returns (plan as text, number of test steps, list of format problems)."""
    ieds, nodes = engine.read_scd(scd_file)
    addresses = list(inputs) + [assess] + ([command] if command else [])
    missing = engine.missing_signals(nodes, addresses)
    if missing:
        raise PlanError("Not in the SCD file: " + ", ".join(missing))
    plan = engine.build_plan(name, formula.strip(), list(inputs), assess, command, test_type, engine.find_device(ieds, assess))
    return engine.plan_text(plan), len(plan["testCases"][0]["testSteps"]), engine.format_problems(plan)


def generate(formula, inputs, assess, command, test_type, scd_file, out_path):
    """Writes the JSON test plan. The plan is named after the file. Returns (test steps, format problems)."""
    if not out_path.lower().endswith(".json"):
        out_path += ".json"
    name = os.path.basename(out_path)[:-5]
    text, steps, problems = make_plan(formula, inputs, assess, command, test_type, scd_file, name)
    with open(out_path, "w") as f:
        f.write(text)
    return steps, problems
