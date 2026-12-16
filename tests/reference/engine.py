"""Substation Test Toolkit: the logic.

Turns a logic formula and a list of IEC 61850 signal addresses into a JSON test plan
with one test step for every combination of the inputs.
Uses only the Python standard library.
"""
import ast
import itertools
import json
import xml.etree.ElementTree as ET

PLAN_VERSION = "1.2"
MAX_INPUTS = 10
SINGLE_POINT, SWITCHGEAR = 1, 2
STEP_TIMES = {"assessmentLockoutTime": 1.5, "autoAssessTimeout": 1.5, "switchOperationTime": 1.5}
_ALLOWED = (ast.Expression, ast.BoolOp, ast.UnaryOp, ast.BinOp, ast.Name, ast.Load, ast.And, ast.Or, ast.Not, ast.BitXor)


class PlanError(Exception):
    """A problem the user can fix. The message is written for the user."""


# ------------------------------------------------------------------ the formula
def input_names(n):
    return [f"Input{i}" for i in range(1, n + 1)]


def check_formula(formula, n):
    """Returns None when the formula is usable for n inputs, else a message for the user."""
    try:
        tree = ast.parse(formula.strip(), mode="eval")
    except SyntaxError:
        return "The formula is not complete. Use Input names with and, or, not and brackets."
    known = set(input_names(n))
    used = set()
    for node in ast.walk(tree):
        if not isinstance(node, _ALLOWED):
            return "The formula can use Input names, and, or, not, ^ and brackets only."
        if isinstance(node, ast.Name):
            if node.id not in known:
                return f"The formula uses a name the tool does not know: {node.id}. Use Input1 to Input{n}."
            used.add(node.id)
    unused = [x for x in input_names(n) if x not in used]
    if unused:
        return "The formula does not use " + ", ".join(unused) + "."
    return None


def truth_rows(formula, n):
    """Every combination of n inputs, all False first, with the result of the formula."""
    problem = check_formula(formula, n)
    if problem:
        raise PlanError(problem)
    code = compile(ast.parse(formula.strip(), mode="eval"), "<logic>", "eval")
    names = input_names(n)
    rows = []
    for combo in itertools.product((False, True), repeat=n):
        rows.append((combo, bool(eval(code, {"__builtins__": {}}, dict(zip(names, combo))))))
    return rows


# ------------------------------------------------------------------ the SCD file
def read_scd(scd_file):
    """Returns (IED names in file order, set of logical node addresses used in the substation section)."""
    first_ns = None
    for _, (prefix, uri) in ET.iterparse(scd_file, events=("start-ns",)):
        first_ns = uri
        break
    tag = (lambda name: "{" + first_ns + "}" + name) if first_ns else (lambda name: name)
    root = ET.parse(scd_file).getroot()
    ieds = [e.get("name") for e in root.iter(tag("IED")) if e.get("name")]
    nodes = set()
    for e in root.iter(tag("LNode")):
        ied, ld, cls = e.get("iedName", ""), e.get("ldInst", ""), e.get("lnClass", "")
        if ied and ld and cls:
            nodes.add(f"{ied}{ld}/{e.get('prefix', '')}{cls}{e.get('lnInst', '')}")
    return ieds, nodes


def find_device(ieds, assess):
    """The device under test: the first IED whose name is part of the output signal's device part."""
    device_part = assess.split("/")[0]
    return next((name for name in ieds if name in device_part), None)


def missing_signals(nodes, addresses):
    return [a for a in addresses if a.split(".")[0] not in nodes]


# ------------------------------------------------------------------ checking the signals one by one
def read_data_model(scd_file):
    """Returns (logical node address -> type, type templates) from the IED and template sections."""
    root = ET.parse(scd_file).getroot()
    ns = root.tag[:root.tag.index("}") + 1] if root.tag.startswith("{") else ""
    ln_types = {}
    for ied in root.iter(ns + "IED"):
        for ld in ied.iter(ns + "LDevice"):
            for ln in ld:
                if ln.tag in (ns + "LN0", ns + "LN"):
                    name = f"{ln.get('prefix') or ''}{ln.get('lnClass') or ''}{ln.get('inst') or ''}"
                    ln_types[f"{ied.get('name')}{ld.get('inst')}/{name}"] = ln.get("lnType")
    kinds = {}
    for kind, child_tags in (("LNodeType", ("DO",)), ("DOType", ("SDO", "DA")), ("DAType", ("BDA",))):
        for t in root.iter(ns + kind):
            kinds[t.get("id")] = {c.get("name"): c.get("type") for c in t if c.tag[len(ns):] in child_tags}
    return ln_types, kinds


def check_signals(scd_file, signals):
    """signals is a list of (name, address). Returns one {"name", "address", "ok", "problem"} for each.
    scd_file may be None: then only the checks that need no file are made."""
    nodes, ln_types, kinds = None, {}, {}
    if scd_file:
        _, nodes = read_scd(scd_file)
        ln_types, kinds = read_data_model(scd_file)
    seen, results = {}, []
    for name, address in signals:
        address = (address or "").strip()
        problem = _signal_problem(name, address, seen, nodes, ln_types, kinds)
        if address and name.startswith("Input"):
            seen.setdefault(address, name)
        results.append({"name": name, "address": address, "ok": problem is None, "problem": problem or ""})
    return results


def _signal_problem(name, address, seen, nodes, ln_types, kinds):
    if not address:
        return "No address."
    device, _, rest = address.partition("/")
    parts = rest.split(".")
    if not device or not all(parts):
        return "The address needs the form Device/LogicalNode.DataObject."
    if name.startswith("Input") and address in seen:
        return f"Same address as {seen[address]}."
    if nodes is None:
        return None
    node = f"{device}/{parts[0]}"
    if node not in nodes:
        if node in ln_types:
            return f"Logical node {parts[0]} is in the device, but not in the substation section of the SCD file."
        return f"Logical node {parts[0]} is not in the SCD file."
    members, parent = kinds.get(ln_types.get(node)), "logical node " + parts[0]
    for i, part in enumerate(parts[1:]):
        if members is None:                      # the file does not describe this level: nothing to compare with
            return None
        if part not in members:
            return f"{'Data object' if i == 0 else 'Data attribute'} {part} is not in {parent}."
        members, parent = kinds.get(members[part]), ("data object " if i == 0 else "data attribute ") + part
    return None


# ------------------------------------------------------------------ the test plan
def build_plan(name, formula, inputs, assess, command, test_type, parent):
    """inputs: addresses of Input1..InputN. command: address or None. Returns the plan as a dict."""
    if not 1 <= len(inputs) <= MAX_INPUTS:
        raise PlanError(f"The tool handles 1 to {MAX_INPUTS} inputs.")
    rows = truth_rows(formula, len(inputs))
    switchgear = test_type == SWITCHGEAR
    if switchgear:
        word = {False: "POS_ON", True: "POS_OFF"}          # False is a closed switch
        # The starting step has every switch open: the last row of the table. Its result comes from the logic.
        states = [["POS_OFF"] * len(inputs)] + [[word[v] for v in combo] for combo, _ in rows]
        results = [rows[-1][1]] + [r for _, r in rows]
        if False not in results:
            raise PlanError("The output is true for every combination. A switchgear test needs one combination that blocks the command.")
        if True not in results:
            raise PlanError("The output is false for every combination. A switchgear test needs one combination that lets the command go through.")
        commands = ["CAR_NO_OPERATION"] * len(results)
        commands[results.index(True)] = "CAR_POSITION_CHANGED"
        commands[results.index(False)] = "CAR_BLOCKED_BY_INTERLOCKING"
    elif test_type == SINGLE_POINT:
        # The starting step and the first combination carry the text "false"; later steps carry true/false values.
        # This keeps the plan identical to the plans made by the earlier versions of the tool.
        # The starting step has every input false: the first row of the table. Its result comes from the logic.
        states = [["false"] * len(inputs)] * 2 + [list(combo) for combo, _ in rows[1:]]
        results = [rows[0][1]] + [r for _, r in rows]
        commands = None
    else:
        raise PlanError("Unknown test type.")
    steps = []
    for k, (state, result) in enumerate(zip(states, results)):
        expected = [{"signalRef": a, "value": v} for a, v in zip(inputs, state)]
        expected.append({"signalRef": assess, "value": result})
        if switchgear and command:
            expected.append({"signalRef": command, "commandResult": commands[k]})
        steps.append({"description": "", "ordered": not (switchgear and k == 0), "expected": expected})
    case = {"name": name, "parent": parent, "autoSetControlValues": True, "autoAssess": True}
    case.update(STEP_TIMES)
    case["signalGroups"] = [{"groupType": "CONTROL", "signalRefs": list(inputs)},
                            {"groupType": "ASSESS", "signalRefs": [assess]},
                            {"groupType": "COMMAND", "signalRefs": [command] if (switchgear and command) else []}]
    case["testSteps"] = steps
    return {"version": PLAN_VERSION, "testCases": [case]}


def plan_text(plan):
    return json.dumps(plan, indent=2)


def format_problems(plan):
    """Checks the plan against the import format. Returns a list of problems (empty when it is fine)."""
    bad = []
    if not isinstance(plan.get("version"), str):
        bad.append("version is not text")
    cases = plan.get("testCases")
    if not isinstance(cases, list):
        return bad + ["testCases is missing"]
    for c in cases:
        for key, kind in (("name", str), ("parent", str), ("autoSetControlValues", bool), ("autoAssess", bool),
                          ("assessmentLockoutTime", (int, float)), ("autoAssessTimeout", (int, float)),
                          ("switchOperationTime", (int, float)), ("signalGroups", list), ("testSteps", list)):
            if not isinstance(c.get(key), kind) or (kind != bool and isinstance(c.get(key), bool)):
                bad.append(f"{key} is missing or has the wrong kind")
        for g in c.get("signalGroups") or []:
            if g.get("groupType") not in ("CONTROL", "ASSESS", "COMMAND") or not all(isinstance(s, str) for s in g.get("signalRefs", [None])):
                bad.append("a signal group is not valid")
        for s in c.get("testSteps") or []:
            if not isinstance(s.get("ordered"), bool) or not isinstance(s.get("expected"), list):
                bad.append("a test step is not valid")
                continue
            for x in s["expected"]:
                has_value, has_result = "value" in x, "commandResult" in x
                if not isinstance(x.get("signalRef"), str) or has_value == has_result \
                        or (has_value and not isinstance(x["value"], (str, bool))) or (has_result and not isinstance(x["commandResult"], str)):
                    bad.append("an expected value is not valid")
    return bad


# ------------------------------------------------------------------ the logic file (PLCopen XML)
DEBUG = False

def strip_namespace(tree):
    for elem in tree.iter():
        if '}' in elem.tag:
            elem.tag = elem.tag.split('}', 1)[1]
    return tree


def build_expression(node_id, in_vars_dict, blocks_dict, block_inputs):
    if node_id in in_vars_dict:
        return in_vars_dict[node_id]
    if node_id in blocks_dict:
        block_type = blocks_dict[node_id].upper()
        inputs = block_inputs.get(node_id, [])
        input_exprs = []
        for ref_id, is_neg in inputs:
            sub_expr = build_expression(ref_id, in_vars_dict, blocks_dict, block_inputs)
            if is_neg:
                sub_expr = f"not ({sub_expr})"
            input_exprs.append(sub_expr)
        if block_type == "AND":
            return "(" + " and ".join(input_exprs) + ")"
        elif block_type == "OR":
            return "(" + " or ".join(input_exprs) + ")"
        elif block_type == "XOR":
            return "(" + " ^ ".join(input_exprs) + ")"
        else:
            return f"{block_type}(" + ", ".join(input_exprs) + ")"
    if DEBUG:
        print(f"[DEBUG] Unknown reference: {node_id} (not in inputs or blocks)")
    return f"UNKNOWN({node_id})"


def parse_pou(pou):
    blocks, in_vars, out_vars = [], [], []
    in_vars_dict, out_vars_dict, blocks_dict, block_inputs, out_connections = {}, {}, {}, {}, {}

    for block in pou.findall(".//block"):
        block_id = block.attrib['localId']
        type_name = block.attrib['typeName']
        blocks.append((block_id, type_name, 0, 0))
        blocks_dict[block_id] = type_name
        inputs = []
        for input_var in block.findall(".//inputVariables/variable"):
            conn = input_var.find("connectionPointIn/connection")
            if conn is not None:
                ref_id = conn.attrib['refLocalId']
                is_neg = input_var.attrib.get("negated", "false") == "true"
                inputs.append((ref_id, is_neg))
        block_inputs[block_id] = inputs

    for var in pou.findall(".//inVariable"):
        var_id = var.attrib['localId']
        expr = var.find("expression").text
        in_vars.append((var_id, expr, 0, 0))
        in_vars_dict[var_id] = expr

    for var in pou.findall(".//outVariable"):
        var_id = var.attrib['localId']
        expr = var.find("expression").text
        out_vars.append((var_id, expr, 0, 0))
        out_vars_dict[var_id] = expr
        conn = var.find("connectionPointIn/connection")
        if conn is not None:
            ref_id = conn.attrib['refLocalId']
            out_connections[var_id] = ref_id

    return blocks, in_vars, out_vars, block_inputs, out_connections, in_vars_dict, out_vars_dict, blocks_dict


def extract_61850_address(variable_elem):
    try:
        documentation = variable_elem.find('.//documentation')
        if documentation is not None:
            xhtml_elem = documentation.find('.//xhtml')
            if xhtml_elem is not None and xhtml_elem.text:
                address = xhtml_elem.text.strip()
                if '/' in address or '.' in address:
                    return address
    except Exception as e:
        if DEBUG:
            print(f"[DEBUG] Error extracting address for variable {variable_elem.attrib.get('name', 'UNKNOWN')}: {e}")
    return ""
