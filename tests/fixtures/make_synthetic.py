"""Writes the made-up files for tests/verify.js. They are not from a real test set or HMI.
They cover what the real example does not: measurements, single points, a failed step, two IEDs,
another column order, another separator and encoding, day-first dates and a negative clock offset.
Run from the repository root:  python tests/fixtures/make_synthetic.py"""
import datetime as dt, html, os
HERE = os.path.dirname(os.path.abspath(__file__))
Z = lambda t: t.strftime("%Y-%m-%d %H:%M:%S.") + "%03dZ" % (t.microsecond // 1000)

def record(name, ieds):
    """ieds: [(ied line, [(label, reference, [(time, value, expected)])])]. Written as the HTML a test tool puts on the clipboard."""
    out = ["<html><body>", "<p>Synthetic.acc</p>", "<table><tr><td>Creation date/time:</td><td>%s</td></tr><tr><td>Software version:</td><td>0.00 synthetic</td></tr></table>" % Z(ieds[0][1][0][2][0][0]), "<p>Test results</p>"]
    for ied, signals in ieds:
        out += ["<p>%s</p>" % html.escape(ied), "<p>Test case Synthetic – Passed</p>"]
        for label, ref, steps in signals:
            out.append("<p>%s</p>" % html.escape(label))
            for t, value, expected in steps:
                result = "Passed" if value == expected else "Failed"
                out.append("<p>Value: %s – %s – %s</p>" % (value, Z(t + dt.timedelta(seconds=1.5)), result))
                out.append("<table><tr><th>Signal</th><th>Timestamp</th><th>Value</th><th>Expected value</th></tr><tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr></table>" % (html.escape(label.split(": ", 1)[1]), Z(t), value, expected))
                out.append("<p>%s</p>" % ref)
    open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n").write("\n".join(out + ["</body></html>", ""]))

# ---- A: measurements. Tab separated, UTF-8, day-first dates with milliseconds, a field time column, an Identification column.
t0 = dt.datetime(2026, 3, 5, 10, 0, 0)
at = lambda k: t0 + dt.timedelta(seconds=5 * k, milliseconds=40 * k)
volts = [(at(0), "63.5", "63.5"), (at(1), "0", "0"), (at(2), "66.4", "66.4"), (at(3), "63.5", "63.5")]
amps = [(at(4), "0", "0"), (at(5), "400", "400"), (at(6), "1250.75", "1250.75"), (at(7), "0", "0")]
record("synthetic_measurements_record.html", [("S1Q1MU1 - Synthetic merging unit", [("U L1: Voltage L1", "S1Q1MU1Meas/MMXU1.PhV.phsA", volts), ("I L1: Current L1", "S1Q1MU1Meas/MMXU1.A.phsA", amps)])])
off = dt.timedelta(hours=1, seconds=-3)                       # the HMI shows local time, one hour ahead, and its clock is 3 s slow
hmi = lambda t: (t + off + dt.timedelta(milliseconds=300)).strftime("%d.%m.%Y %H:%M:%S,") + "%03d" % ((t + off + dt.timedelta(milliseconds=300)).microsecond // 1000)
fld = lambda t: (t + dt.timedelta(milliseconds=12)).strftime("%Y-%m-%d %H:%M:%S.") + "%03d" % ((t + dt.timedelta(milliseconds=12)).microsecond // 1000)
rows = [[hmi(t0 - dt.timedelta(minutes=9)), "BAY1_F", "S1Q1MU1Meas/MMXU1.Hz[MX]", "50,01", fld(t0 - dt.timedelta(minutes=9)), ""]]
shown = {"63.5": "63,5", "0": "0", "66.4": "66,4", "400": "400", "1250.75": "1275,8"}      # the HMI shows one current 2 % too high
for name, ref, steps in (("BAY1_U_L1", "S1Q1MU1Meas/MMXU1.PhV.phsA[MX]", volts), ("BAY1_I_L1", "S1Q1MU1Meas/MMXU1.A.phsA[MX]", amps)):
    for t, value, _ in steps:
        rows.append([hmi(t), name, ref, shown[value], fld(t), "Limit high" if value == "66.4" else ""])
rows.append([hmi(t0 + dt.timedelta(minutes=3)), "BAY1_F", "S1Q1MU1Meas/MMXU1.Hz[MX]", "49,98", fld(t0 + dt.timedelta(minutes=3)), ""])
open(os.path.join(HERE, "synthetic_measurements_hmi.txt"), "w", encoding="utf-8", newline="").write("".join("\t".join(r) + "\r\n" for r in rows))

# ---- B: single points on two IEDs. Semicolon separated, Windows ANSI, columns in another order, 1 s resolution, HMI clock 125 s behind.
t0 = dt.datetime(2026, 11, 20, 8, 0, 0, 250000)
at = lambda k: t0 + dt.timedelta(seconds=5 * k)
pair = lambda k, second=("Off", "Off"): [(at(k), "On", "On"), (at(k + 1),) + second]
record("synthetic_two_ieds_record.html", [
    ("K1A1 - Synthetic bay unit", [("Trip: General trip", "K1A1Prot/PTRC1.Tr", pair(0)), ("Alarm: Gas pressure low", "K1A1Ctrl/SIMG1.InsAlm", pair(2))]),
    ("K2A1 - Synthetic bay unit", [("Start: Pickup", "K2A1Prot/PTOC1.Str", pair(4, ("On", "Off"))), ("Block: Blocked", "K2A1Prot/PTOC1.Blk", pair(6))])])
hmi = lambda t: (t - dt.timedelta(seconds=125) + dt.timedelta(milliseconds=300)).strftime("%d/%m/%Y %H:%M:%S")
rows = [["", "", "Störung Kommunikation", hmi(t0 - dt.timedelta(minutes=20))], ["1", "K1_TRIP", "ON", hmi(at(0))], ["0", "K1_TRIP", "Off", hmi(at(1))],
        ["1", "K1_GAS", "On", hmi(at(2))], ["0", "K1_GAS", "Of", hmi(at(3))], ["1", "K2_START", "On", hmi(at(4))], ["0", "K9_OTHER", "Off", hmi(at(11))]]
open(os.path.join(HERE, "synthetic_two_ieds_hmi.txt"), "w", encoding="cp1252", newline="").write("".join(";".join(r) + "\r\n" for r in rows))
print("synthetic files written to", HERE)
