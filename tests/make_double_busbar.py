"""Makes the double busbar example in examples/double_busbar: one logic file and three station files.

Run from the repository root:  python tests/make_double_busbar.py [output folder]

Everything in the files is made up: the station, the bays, the maker, the types and the addresses. The three
station files hold the same station. In the first one only feeder Q01 has its interlocking function. In the second one
both feeders have it. There is no IED in these two, so they are system specifications (.ssd). In the third one each
function is placed in the IEDs, so each LNode names its IED and logical device. The identifiers (uuid) are worked out
from the names, so they are the same in all files and in every run."""
import os, sys, uuid
from xml.sax.saxutils import quoteattr

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "examples", "double_busbar")
LOGIC, START, BEFORE, AFTER = "double_busbar_logic.xml", "double_busbar_0_start.ssd", "double_busbar_1_specified.ssd", "double_busbar_2_in_IEDs.scd"
SPACE = uuid.UUID("6f0c6a52-6c0e-5b0e-9c55-0d0f5a1e2b61")
STATION, LEVEL = "DEMO", "E1"
MAKER, TYPE, LD = "Example Maker", "Example Bay Controller", "CTRL"

# The switches of each bay: name, kind (CBR breaker, DIS disconnector or earthing switch), the two nodes it connects,
# the place on the single line diagram, a description. Q09 is the bus coupler: it also has the busbar earthing switches.
FEEDER = [("QB1", "DIS", "BB1", "N1", 1, 1, "Busbar 1 disconnector"), ("QB2", "DIS", "BB2", "N1", 3, 1, "Busbar 2 disconnector"),
          ("QC1", "DIS", "N1", "earth", 1, 3, "Earthing switch between the busbar disconnectors and the breaker"),
          ("QA1", "CBR", "N1", "N2", 2, 4, "Circuit breaker"), ("QB9", "DIS", "N2", "N3", 2, 6, "Line disconnector"),
          ("QC9", "DIS", "N3", "earth", 3, 7, "Line earthing switch")]
COUPLER = [("QB1", "DIS", "BB1", "N1", 1, 1, "Coupler disconnector, busbar 1"), ("QA1", "CBR", "N1", "N2", 2, 3, "Coupler circuit breaker"),
           ("QB2", "DIS", "N2", "BB2", 3, 1, "Coupler disconnector, busbar 2"), ("QC11", "DIS", "BB1", "earth", 1, 5, "Earthing switch of busbar 1"),
           ("QC21", "DIS", "BB2", "earth", 3, 5, "Earthing switch of busbar 2")]
BAYS = [("Q01", "Feeder 1", FEEDER, 1), ("Q02", "Feeder 2", FEEDER, 6), ("Q09", "Bus coupler", COUPLER, 11)]
# In the coupler the logical nodes have the prefix BC, so that they differ from those of the feeder inside one function.
prefix = lambda bay, switch: ("BC" if bay == "Q09" and not switch.startswith("QC") else "") + switch
ied_of = lambda bay: f"{LEVEL}{bay}BCU"


def variables(switch):
    """The inputs of the interlocking of QB1 or QB2 of a feeder: variable, bay of the switch (None: the own bay), switch."""
    other, earth = ("QB2", "QC11") if switch == "QB1" else ("QB1", "QC21")
    return [("QC1_Pos", None, "QC1"), (f"{earth}_Pos", "Q09", earth), ("QA1_Pos", None, "QA1"), (f"{other}_Pos", None, other),
            ("BC_QA1_Pos", "Q09", "QA1"), ("BC_QB1_Pos", "Q09", "QB1"), ("BC_QB2_Pos", "Q09", "QB2")]


def uid(*names):
    return str(uuid.uuid5(SPACE, "/".join(names)))


def tag(element, close=True, /, **attrs):
    return "<" + element + "".join(f" {k.replace('__', ':')}={quoteattr(str(v))}" for k, v in attrs.items()) + ("/>" if close else ">")


# ---------------------------------------------------------------- the logic file (IEC 61131-10 XML)
def logic():
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           "<!-- Double busbar example: the interlocking of the busbar disconnectors QB1 and QB2 of a feeder.",
           "     A made-up file in the XML exchange format of IEC 61131-10. A position is a number: 0 in between, 1 open, 2 closed,",
           "     3 bad. Each position is compared with 1 (EQ), so the result is true when the switch is open.",
           "     The disconnector may move when both earthing switches are open, and either the feeder is off (breaker and other",
           "     disconnector open), or the other disconnector and the whole bus coupler are closed. -->",
           '<Project xmlns="www.iec.ch/public/TC65SC65BWG7TF10" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" schemaVersion="1.0">',
           '  <FileHeader companyName="Example" productName="Double busbar example" productVersion="1"/>',
           '  <ContentHeader name="DoubleBusbar" creationDateTime="2026-12-22T00:00:00Z"/>', "  <Types>", "    <GlobalNamespace>"]
    for switch in ("QB1", "QB2"):
        names = [v[0] for v in variables(switch)]
        source = {n: i + 1 for i, n in enumerate(names)}
        var = lambda n, t: f'            <Variable name="{n}"><Type><TypeName>{t}</TypeName></Type></Variable>'
        out += [f'      <FunctionBlock name="{switch}_Interlocking">', "        <Parameters>", "          <InputVars>"]
        out += [var(n, "BYTE") for n in names]
        out += ["          </InputVars>", "          <OutputVars>", var(f"{switch}_EnaOpn", "BOOL"), var(f"{switch}_EnaCls", "BOOL"),
                "          </OutputVars>", "        </Parameters>", "        <MainBody>", '          <BodyContent xsi:type="FBD">', '            <Network evaluationOrder="0">']
        place = lambda x, y, w, h: [f'                <RelPosition x="{x}" y="{y}"/>', f'                <Size x="{w}" y="{h}"/>']
        # The drawing, from left to right: a row for each position (the position above the constant 1, and the comparison
        # beside them), then the gates, then the outputs. The points: 1 to 7 the positions, 11 to 14 the gates,
        # 21 to 27 the constants, 31 to 37 the comparisons.
        row = lambda i: 40 + 180 * i
        tile = lambda n, y, number: [f'              <FbdObject xsi:type="DataSource" identifier="{n}">', *place(80, y, 140, 64),
                                     f'                <ConnectionPointOut connectionPointOutId="{number}"/>', "              </FbdObject>"]
        for i, n in enumerate(names):
            out += tile(n, row(i), source[n]) + tile("1", row(i) + 80, 20 + source[n])

        def block(name, kind, ins, number, x, y):
            rows = [f'              <FbdObject xsi:type="Block" typeName="{kind}" instanceName="{name}">', *place(x, y, 120, 30 + 30 * len(ins)), "                <InputVariables>"]
            for i, (src, neg) in enumerate(ins):
                rows.append(f'                  <InputVariable parameterName="IN{i + 1}"' + (' negated="true"' if neg else "") + f'><ConnectionPointIn><Connection refConnectionPointOutId="{src}"/></ConnectionPointIn></InputVariable>')
            return rows + ["                </InputVariables>", f'                <OutputVariables><OutputVariable parameterName="OUT"><ConnectionPointOut connectionPointOutId="{number}"/></OutputVariable></OutputVariables>', "              </FbdObject>"]
        for i, n in enumerate(names):
            out += block(n.replace("_Pos", "_Open"), "EQ", [(source[n], False), (20 + source[n], False)], 30 + source[n], 300, row(i) + 27)
        out += block("FeederOff", "AND", [(33, False), (34, False)], 11, 520, 517)
        out += block("BusbarsTied", "AND", [(34, True), (35, True), (36, True), (37, True)], 12, 520, 847)
        out += block("OneOfBoth", "OR", [(11, False), (12, False)], 13, 740, 697)
        out += block("Release", "AND", [(31, False), (32, False), (13, False)], 14, 960, 322)
        for i, n in enumerate((f"{switch}_EnaOpn", f"{switch}_EnaCls")):
            out += [f'              <FbdObject xsi:type="DataSink" identifier="{n}">', *place(1180, 310 + 80 * i, 140, 64),
                    '                <ConnectionPointIn><Connection refConnectionPointOutId="14"/></ConnectionPointIn>', "              </FbdObject>"]
        out += ["            </Network>", "          </BodyContent>", "        </MainBody>", "      </FunctionBlock>"]
    return "\n".join(out + ["    </GlobalNamespace>", "  </Types>", "  <Instances/>", "</Project>", ""])


# ---------------------------------------------------------------- the SCD files
def lnode(path, bay, switch, cls, placed):
    """A logical node of the station: specified by its type only, or placed in an IED."""
    where = dict(iedName=ied_of(bay), ldInst=LD) if placed else {}
    return tag("LNode", **where, prefix=prefix(bay, switch), lnClass=cls, lnInst="1", lnType=f"Demo_{cls}", uuid=uid(*path, bay, switch, cls))


def function(bay, placed, pad):
    path = [STATION, LEVEL, bay, "Interlocking"]
    out = [tag("Function", False, name="Interlocking", desc="Interlocking of the busbar disconnectors", uuid=uid(*path))]
    for switch in ("QB1", "QB2"):
        here, ins = path + [switch], variables(switch)
        node = lambda b, s, cls: uid(*here, b, s, cls)
        out.append("  " + tag("SubFunction", False, name=switch, desc=f"Release of {switch}", uuid=uid(*here)))
        out.append('    <Private type="eIEC61850-6-100">')
        out.append("      " + tag("eIEC61850-6-100:BehaviorDescription", False, name=f"{switch}_Interlocking", desc=f"When {switch} may open or close",
                                  format="IEC 61131", fileReference=LOGIC, isSpecification="true", isSimulation="true", uuid=uid(*here, "behavior")))
        for name, b, s in ins:
            b = b or bay
            out.append("        " + tag("eIEC61850-6-100:InputVar", varName=name, dataName=f"{prefix(b, s)}CSWI1.Pos.stVal", lnodeUuid=node(b, s, "CSWI"), doName="Pos", daName="stVal"))
        for data in ("EnaOpn", "EnaCls"):
            out.append("        " + tag("eIEC61850-6-100:OutputVar", varName=f"{switch}_{data}", dataName=f"{switch}CILO1.{data}.stVal", lnodeUuid=node(bay, switch, "CILO"), doName=data, daName="stVal"))
        out += ["      </eIEC61850-6-100:BehaviorDescription>", "    </Private>"]
        out += ["    " + lnode(here, b or bay, s, "CSWI", placed) for _, b, s in ins]
        out += ["    " + lnode(here, bay, switch, "CSWI", placed), "    " + lnode(here, bay, switch, "CILO", placed), "  </SubFunction>"]
    return [pad + line for line in out + ["</Function>"]]


def application(feeders):
    """The application that groups the interlocking functions: one role, with one content for each feeder that has the function."""
    x, path = "eIEC61850-6-100:", [STATION, LEVEL, "FeederInterlocking"]
    out = ['<Private type="eIEC61850-6-100">', "  " + tag(x + "Application", False, name="FeederInterlocking", desc="Interlocking of the busbar disconnectors in all feeders", uuid=uid(*path)),
           "    " + tag(x + "FunctionRole", False, name="Feeder", desc="A feeder with two busbar disconnectors", cardinality="1..n", uuid=uid(*path, "Feeder"))]
    for i, bay in enumerate(feeders):
        here = [STATION, LEVEL, bay, "Interlocking"]
        out += [f'      <{x}FunctionRoleContent roleInst="{i + 1}">', "        " + tag(x + "FunctionRef", False, function="/".join(here), functionUuid=uid(*here))]
        ref = lambda sw, b, s, cls, do: "            " + tag(x + "LNodeDataRef", data=f"{sw}/{prefix(b, s)}{cls}1.{do}.stVal", lnodeUuid=uid(*here, sw, b, s, cls), doName=do, daName="stVal")
        for role, rows in (("Positions", [ref(sw, b or bay, s, "CSWI", "Pos") for sw in ("QB1", "QB2") for _, b, s in variables(sw)]),
                           ("Releases", [ref(sw, bay, sw, "CILO", do) for sw in ("QB1", "QB2") for do in ("EnaOpn", "EnaCls")])):
            out += ["          " + tag(x + "SignalRole", False, name=role, uuid=uid(*path, bay, role)), *rows, f"          </{x}SignalRole>"]
        out += [f"        </{x}FunctionRef>", f"      </{x}FunctionRoleContent>"]
    return ["      " + line for line in out + [f"    </{x}FunctionRole>", f"  </{x}Application>", "</Private>"]]


def substation(placed, feeders):
    path = f"{STATION}/{LEVEL}"
    out = ["  " + tag("Substation", False, name=STATION, desc="Made-up station for the double busbar example", uuid=uid(STATION)),
           "    " + tag("VoltageLevel", False, name=LEVEL, desc="Double busbar", nomFreq="50", numPhases="3", uuid=uid(STATION, LEVEL)), *application(feeders),
           '      <Voltage unit="V" multiplier="k">110</Voltage>']
    for i, bar in enumerate(("BB1", "BB2")):
        out += ["      " + tag("Bay", False, name=bar, desc=f"Busbar {i + 1}", sxy__x=1, sxy__y=1 + i, sxy__dir="horizontal", uuid=uid(STATION, LEVEL, bar)),
                "        " + tag("ConnectivityNode", name="N", pathName=f"{path}/{bar}/N", uuid=uid(STATION, LEVEL, bar, "N")), "      </Bay>"]
    for bay, desc, switches, x in BAYS:
        out.append("      " + tag("Bay", False, name=bay, desc=desc, sxy__x=x, sxy__y=4, uuid=uid(STATION, LEVEL, bay)))
        inner = []
        for name, kind, a, b, sx, sy, text in switches:
            out.append("        " + tag("ConductingEquipment", False, name=name, type=kind, desc=text, sxy__x=sx, sxy__y=sy, uuid=uid(STATION, LEVEL, bay, name)))
            out.append("          " + lnode([STATION, LEVEL, bay, name], bay, name, "XCBR" if kind == "CBR" else "XSWI", placed))
            for t, node in (("T1", a), ("T2", b)):
                if node.startswith("BB"):
                    out.append("          " + tag("Terminal", name=t, connectivityNode=f"{path}/{node}/N", substationName=STATION, voltageLevelName=LEVEL, bayName=node, cNodeName="N"))
                else:
                    c = "grounded" if node == "earth" else node
                    if c not in inner:
                        inner.append(c)
                    out.append("          " + tag("Terminal", name=t, connectivityNode=f"{path}/{bay}/{c}", substationName=STATION, voltageLevelName=LEVEL, bayName=bay, cNodeName=c))
            out.append("        </ConductingEquipment>")
        if bay != "Q09":
            out += ["        " + tag("ConductingEquipment", False, name="Line", type="IFL", desc="Overhead line", sxy__x=2, sxy__y=8, uuid=uid(STATION, LEVEL, bay, "Line")),
                    "          " + tag("Terminal", name="T1", connectivityNode=f"{path}/{bay}/N3", substationName=STATION, voltageLevelName=LEVEL, bayName=bay, cNodeName="N3"), "        </ConductingEquipment>"]
        out += ["        " + tag("ConnectivityNode", name=c, pathName=f"{path}/{bay}/{c}", uuid=uid(STATION, LEVEL, bay, c)) for c in inner]
        if bay in feeders:
            out += function(bay, placed, "        ")
        out.append("      </Bay>")
    return out + ["    </VoltageLevel>", "  </Substation>"]


def communication():
    out = ["  <Communication>", '    <SubNetwork name="StationBus" type="8-MMS">']
    for i, (bay, *_) in enumerate(BAYS):
        out += ["      " + tag("ConnectedAP", False, iedName=ied_of(bay), apName="S1"), "        <Address>", f'          <P type="IP">192.0.2.{11 + i}</P>', '          <P type="IP-SUBNET">255.255.255.0</P>',
                '          <P type="OSI-TSEL">0001</P>', '          <P type="OSI-SSEL">0001</P>', '          <P type="OSI-PSEL">00000001</P>', "        </Address>", "      </ConnectedAP>"]
    return out + ["    </SubNetwork>", "  </Communication>"]


def ied(bay, desc, switches):
    name = ied_of(bay)
    out = ["  " + tag("IED", False, name=name, desc=f"{desc}, bay controller", manufacturer=MAKER, type=TYPE, configVersion="1", originalSclVersion="2007", originalSclRevision="C", originalSclRelease="5", uuid=uid(name)),
           '    <Services nameLength="64">', "      <DynAssociation max=\"5\"/>", "      <GetDirectory/>", "      <GetDataObjectDefinition/>", "      <DataObjectDirectory/>", "      <GetDataSetValue/>", "      <DataSetDirectory/>",
           '      <ConfDataSet max="10" maxAttributes="100"/>', "      <ReadWrite/>", '      <ConfReportControl max="10"/>', "      <GetCBValues/>", "    </Services>",
           '    <AccessPoint name="S1">', "      <Server>", '        <Authentication none="true"/>', "        " + tag("LDevice", False, inst=LD, desc="Control and interlocking"),
           '          <LN0 lnClass="LLN0" inst="" lnType="Demo_LLN0">', '            <DataSet name="Positions">']
    member = lambda s, cls, do: tag("FCDA", ldInst=LD, prefix=prefix(bay, s), lnClass=cls, lnInst="1", doName=do, fc="ST")
    out += ["              " + member(s[0], "CSWI", "Pos") for s in switches]
    out += ["              " + member(s[0], "CILO", d) for s in switches for d in ("EnaOpn", "EnaCls")]
    out += ["            </DataSet>", '            <ReportControl name="Positions" datSet="Positions" rptID="Positions" confRev="1" buffered="true" bufTime="100">', '              <TrgOps dchg="true" qchg="true" gi="true"/>',
            '              <OptFields seqNum="true" timeStamp="true" dataSet="true" reasonCode="true"/>', '              <RptEnabled max="2"/>', "            </ReportControl>", "          </LN0>",
            '          <LN lnClass="LPHD" inst="1" lnType="Demo_LPHD"/>']
    for s, kind, *_ in switches:
        for cls in ("CSWI", "CILO", "XCBR" if kind == "CBR" else "XSWI"):
            out.append("          " + tag("LN", prefix=prefix(bay, s), lnClass=cls, inst="1", lnType=f"Demo_{cls}"))
    return out + ["        </LDevice>", "      </Server>", "    </AccessPoint>", "  </IED>"]


def templates():
    do = lambda name, kind: f'      <DO name="{name}" type="Demo_{kind}"/>'
    common = [do("Beh", "ENS_Beh")]
    root = [do("NamPlt", "LPL"), do("Beh", "ENS_Beh"), do("Health", "ENS_Health"), do("Mod", "ENC_Mod")]
    equipment = common + [do("Pos", "DPC_status"), do("BlkOpn", "SPC"), do("BlkCls", "SPC"), do("Loc", "SPS"), do("OpCnt", "INS")]
    nodes = {"LLN0": root, "LPHD": [do("PhyNam", "DPL"), do("PhyHealth", "ENS_Health"), do("Proxy", "SPS")], "CSWI": common + [do("Pos", "DPC")], "CILO": common + [do("EnaOpn", "SPS"), do("EnaCls", "SPS")],
             "XCBR": equipment, "XSWI": equipment + [do("SwTyp", "ENS_SwTyp")]}
    da = lambda name, kind, fc, extra="": f'      <DA name="{name}" bType="{kind}" fc="{fc}"{extra}/>'
    q_t = [da("q", "Quality", "ST", ' qchg="true"'), da("t", "Timestamp", "ST")]
    st = lambda kind, extra="": [da("stVal", kind, "ST", ' dchg="true"' + extra)] + q_t
    enum = lambda name: st("Enum", f' type="Demo_{name}"')
    model = lambda value: [f'      <DA name="ctlModel" bType="Enum" fc="CF" type="Demo_CtlModels"><Val>{value}</Val></DA>']
    text = lambda name, value: f'      <DA name="{name}" bType="VisString255" fc="DC"><Val>{value}</Val></DA>'
    oper = ' type="Demo_Oper"'
    kinds = {"SPS": ("SPS", st("BOOLEAN")), "INS": ("INS", st("INT32")), "DPC_status": ("DPC", st("Dbpos") + model("status-only")), "SPC": ("SPC", st("BOOLEAN") + model("status-only")),
             "DPC": ("DPC", st("Dbpos") + model("direct-with-normal-security") + [da("Oper", "Struct", "CO", oper)]),
             "ENS_Beh": ("ENS", enum("Beh")), "ENS_Health": ("ENS", enum("Health")), "ENS_SwTyp": ("ENS", enum("SwTyp")), "ENC_Mod": ("ENC", enum("Beh") + model("status-only")),
             "LPL": ("LPL", [text("vendor", MAKER), text("swRev", "1.0"), '      <DA name="ldNs" bType="VisString255" fc="EX"><Val>IEC 61850-7-4:2007B</Val></DA>', text("configRev", "1")]),
             "DPL": ("DPL", [text("vendor", MAKER), text("model", TYPE)])}
    enums = {"Beh": [(1, "on"), (2, "blocked"), (3, "test"), (4, "test/blocked"), (5, "off")], "Health": [(1, "Ok"), (2, "Warning"), (3, "Alarm")],
             "SwTyp": [(1, "Load Break"), (2, "Disconnector"), (3, "Earthing Switch"), (4, "High Speed Earthing Switch")],
             "CtlModels": [(0, "status-only"), (1, "direct-with-normal-security"), (2, "sbo-with-normal-security"), (3, "direct-with-enhanced-security"), (4, "sbo-with-enhanced-security")],
             "OrCat": [(0, "not-supported"), (1, "bay-control"), (2, "station-control"), (3, "remote-control"), (4, "automatic-bay"), (5, "automatic-station"), (6, "automatic-remote"), (7, "maintenance"), (8, "process")]}
    out = ["  <DataTypeTemplates>"]
    for cls, rows in nodes.items():
        out += [f'    <LNodeType id="Demo_{cls}" lnClass="{cls}">', *rows, "    </LNodeType>"]
    for name, (cdc, rows) in kinds.items():
        out += [f'    <DOType id="Demo_{name}" cdc="{cdc}">', *rows, "    </DOType>"]
    out += ['    <DAType id="Demo_Oper">', '      <BDA name="ctlVal" bType="BOOLEAN"/>', '      <BDA name="origin" bType="Struct" type="Demo_Originator"/>', '      <BDA name="ctlNum" bType="INT8U"/>', '      <BDA name="T" bType="Timestamp"/>',
            '      <BDA name="Test" bType="BOOLEAN"/>', '      <BDA name="Check" bType="Check"/>', '      <ProtNs>IEC 61850-8-1:2003</ProtNs>', "    </DAType>",
            '    <DAType id="Demo_Originator">', '      <BDA name="orCat" bType="Enum" type="Demo_OrCat"/>', '      <BDA name="orIdent" bType="Octet64"/>', "    </DAType>"]
    for name, rows in enums.items():
        out += [f'    <EnumType id="Demo_{name}">', *[f'      <EnumVal ord="{o}">{v}</EnumVal>' for o, v in rows], "    </EnumType>"]
    return out + ["  </DataTypeTemplates>"]


def scd(revision, placed, feeders):
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<SCL xmlns="http://www.iec.ch/61850/2003/SCL" xmlns:sxy="http://www.iec.ch/61850/2003/SCLcoordinates" xmlns:eIEC61850-6-100="http://www.iec.ch/61850/2019/SCL/6-100" version="2007" revision="C" release="5" '
           'eIEC61850-6-100:version="2019" eIEC61850-6-100:revision="C" eIEC61850-6-100:release="1">',
           "  " + tag("Header", id="Double busbar example", version="1", revision=revision, toolID="make_double_busbar.py", nameStructure="IEDName", uuid=uid("header"))]
    out += substation(placed, feeders)
    if placed:
        out += communication()
        for bay, desc, switches, _ in BAYS:
            out += ied(bay, desc, switches)
    return "\n".join(out + templates() + ["</SCL>", ""])


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, text in ((LOGIC, logic()), (START, scd(1, False, ["Q01"])), (BEFORE, scd(2, False, ["Q01", "Q02"])), (AFTER, scd(3, True, ["Q01", "Q02"]))):
        with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        print("written", name, len(text))
