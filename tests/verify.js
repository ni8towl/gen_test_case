// Checks the signal verification: the file readers, the reading of the HMI file, the clock offset, the pairing and the report.
// examples/signal_verification holds one folder for each HMI: a real test record and a real HMI event list, with device and computer names replaced.
// tests/fixtures holds made-up files (made by make_synthetic.py) for the cases the real files do not cover.
// Run from the repository root:  npm install --no-save @xmldom/xmldom   then   node tests/verify.js
"use strict";
const fs = require("fs"), path = require("path");
globalThis.DOMParser = require("@xmldom/xmldom").DOMParser;
const V = globalThis.Verify = require("../web/verify/core.js");
require("../web/verify/sources/testset_stationscout.js"); require("../web/verify/sources/hmi_zenon.js"); require("../web/verify/sources/hmi_ds_agile_aview.js");
const ROOT = path.dirname(__dirname), bytes = (...p) => new Uint8Array(fs.readFileSync(path.join(ROOT, ...p)));
const scout = V.SOURCES.testset[0], zenon = V.SOURCES.hmi[0];
let ok = true;
const report = (name, same, extra = "") => { ok = ok && !!same; console.log(name.padEnd(44), same ? "ok" : "WRONG", extra); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const verdicts = (r) => r.signals.map((s) => s.rows.map((x) => x.verdict[0]).join("")).join(" ");
const paste = (file) => scout.readPaste(fs.readFileSync(path.join(ROOT, "tests", "fixtures", file), "utf8"), "");

(async () => {
  // ---- the real example
  const record = await scout.readFile(bytes("examples", "signal_verification", "zenon", "test_record_stationscout.xlsx"));
  const table = zenon.readFile(bytes("examples", "signal_verification", "zenon", "hmi_event_list_zenon.txt"));
  report("test record: steps, signals, IED", record.steps.length === 20 && new Set(record.steps.map((s) => s.key)).size === 4 && record.steps.every((s) => s.ied === "AA1E1Q01BPCU" && s.result === "Passed" && !s.failed));
  report("test record: first step", same([record.steps[0].label, record.steps[0].ref, record.steps[0].value, V.clock(record.steps[0].time, true)], ["QA1: Control Position", "AA1E1Q01BPCUCircuitBreaker/CSWI1.Pos", "Closed", "23:15:58.702"]));
  report("HMI file: encoding, separator, size", same([table.encoding, table.separator, table.width, table.rows.length], ["UTF-16", "semicolon", 9, 99]));
  const r = V.compare(record, table);
  report("columns found from the content", same(r.roles.slice(0, 5), ["time", "text", "variable", "value", ""]) && r.sure && r.notes.length === 0);
  report("clock offset 59.0 to 60.0 s", r.offset.min >= 59000 && r.offset.max <= 60000 && r.offset.n === 16 && r.res === 1000, V.seconds(r.offset.ms));
  report("pairing", same(r.signals.map((s) => s.variable), ["Q01BCU_QA1_CB_Pos_ST", "Q01BCU_QB1_Disc_Pos_ST", "Q01BCU_QB2_Disc_Pos_ST", "Q01BCU_QC9_EarthSw_Pos_ST"]) && r.signals.every((s) => s.score === 4 && !s.unsure && !s.weak));
  report("16 found, 4 text differs, 4 missing", same(r.count, { steps: 20, found: 16, differs: 4, wrong: 0, missing: 4, failed: 0, unexpected: 0, outside: 5 }) && verdicts(r) === "fdmff fdmff fdmff fdmff");
  report("events outside the test window ignored", r.events.inWindow === 16 && r.signals[0].outside === 5);
  report("findings in words", same(r.findings.map((f) => f.title), ['Value "Intermediate" never appeared in the HMI.', 'HMI text "Open " has a space at the end.', "HMI event times are about 59.5 s later than the test set times.", "No unexpected HMI events for the tested signals during the test."]));

  // ---- StationScout set to local time: the test report writes "+01:00" in place of "Z"; the steps are the same
  {
    const rows = await V.xlsxRows(bytes("examples", "signal_verification", "zenon", "test_record_stationscout.xlsx"));
    const toLocal = (c) => String(c).replace(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})Z/g, (m, y, mo, d, h, mi, sec, ms) => {
      const t = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec, +ms) + 3600e3);
      return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")} ${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}:${String(t.getUTCSeconds()).padStart(2, "0")}.${String(t.getUTCMilliseconds()).padStart(3, "0")}+01:00`; });
    const local = V.readTestRows(rows.map((r) => r.map(toLocal)));
    report("test record in local time: same steps", local.steps.length === 20 && local.warnings.length === 0 && local.steps.every((st, i) => st.time === record.steps[i].time && st.ref === record.steps[i].ref), local.steps.length + " steps");
    const west = V.readTestRows(rows.map((r) => r.map((c) => String(c).replace(/(\.\d{3})Z/g, "$1-0530"))));
    report("test record: a negative offset is added", west.steps.length === 20 && west.steps[0].time === record.steps[0].time + 330 * 60000);
  }
  // ---- values: ON and OFF for True and False, and one number inside a text
  {
    report("value words: ON stands for True, OFF for False", V.textDifference("ON", "True") === 'stands for "True"' && V.textDifference("OFF", "False") === 'stands for "False"');
    const inner = ["NORM [400.00 kV]", "LIML [0.00 Hz]", "NORM [1,5 A]", "Bay 2 Line 1", "220 kV / 110 kV", "Q01_QB1 open", "TRIP", "Bay 2", "Feeder [Q01]", "[230 V]"].map(V.innerNumber);
    report("value words: a number in brackets is read, never a name", JSON.stringify(inner) === JSON.stringify([400, 0, 1.5, null, null, null, null, null, null, 230]), JSON.stringify(inner));
  }

  // ---- the old Excel format (.xls): read the same as the library's reference
  {
    const rows = V.xlsRows(bytes("examples", "signal_verification", "ds_agile_aview", "hmi_event_list_ds_agile_aview.xls"));
    report(".xls: cells read", rows.length === 61 && rows[6][1] === "Date & Time" && rows[7][11] === "NORM [0.00 kV]" && rows[60][11] === "Open" && rows[5][9] === "2026/12/18 18:34:29");
    let refused = false; try { V.xlsRows(new Uint8Array(600)); } catch (e) { refused = /not an .xls file/.test(e.message); }
    report(".xls: another file is refused", refused);
  }

  // ---- the aView pair in parts: a test of single points only, or of measured values only, is read just the same
  {
    const A = ["examples", "signal_verification", "ds_agile_aview"], av = V.SOURCES.hmi.find((x) => x.id === "ds_agile_aview");
    const rec = await scout.readFile(bytes(...A, "test_record_stationscout.xlsx")), hmi = av.readFile(bytes(...A, "hmi_event_list_ds_agile_aview.xls"));
    const part = (keep) => V.compare({ ...rec, steps: rec.steps.filter(keep) }, hmi);
    const leds = part((st) => /^(true|false)$/i.test(st.value)), meas = part((st) => st.num !== null);
    report("aView, single points only: found by ON and OFF", !leds.problem && leds.count.steps === 8 && leds.count.found === 8 && leds.count.wrong === 0, JSON.stringify(leds.count || leds.problem));
    report("aView, measured values only: found by the number in brackets", !meas.problem && meas.count.steps === 18 && meas.count.found === 18 && meas.count.wrong === 0
      && meas.findings.some((f) => f.title === "The HMI writes 18 measured values with a state word: NORM (17), LIML (1)."), JSON.stringify(meas.count || meas.problem));
    // the Real Time Events export has the same columns under another title: the comparison gives the same report
    const live = { ...hmi, rows: hmi.rows.map((r) => r.map((c) => c === "Historian Events" ? "Notification Events" : c)) };
    const hist = V.compare(rec, hmi), rt = V.compare(rec, live);
    report("aView, Real Time Events title: the same report", !same(live.rows, hmi.rows) && same(rt.count, hist.count) && verdicts(rt) === verdicts(hist) && same(rt.findings, hist.findings));
    // two switches shown the wrong way round: a swap, never "the HMI's own name for the state"
    const swap = { ...hmi, rows: hmi.rows.map((r) => /\.89A?\.POSITION$/.test(r[3]) ? r.map((c) => c === "Open" ? "Closed" : c === "Closed" ? "Open" : c) : r) };
    const sw = V.compare(rec, swap), titles = sw.findings.map((f) => f.title);
    report("aView, swapped positions are named as a swap", titles.includes('Value "Open" appeared in the HMI as "Closed", another value of the same signal.') && titles.includes('Value "Closed" appeared in the HMI as "Open", another value of the same signal.')
      && !sw.findings.some((f) => /Open|Closed/.test(f.title) && /own name/.test(f.detail)), titles.join(" | "));
    // one LED shown the wrong way round (True as OFF, False as ON, 1.6 s apart): found at the default tolerance, named as a swap
    const flip = (re) => ({ ...hmi, rows: hmi.rows.map((r) => re.test(r[3]) ? r.map((c) => c === "ON" ? "OFF" : c === "OFF" ? "ON" : c) : r) });
    const ls = V.compare(rec, flip(/ZONE-1 OPTD$/)), lt = ls.findings.map((f) => f.title);
    report("aView, an inverted LED is found and named as a swap", ls.count.wrong === 7 + 2 && lt.includes('Value "True" appeared in the HMI as "OFF", another value of the same signal.')
      && lt.includes('Value "False" appeared in the HMI as "ON", another value of the same signal.') && !ls.findings.some((f) => /"(ON|OFF)"/.test(f.title) && /own name/.test(f.detail)), JSON.stringify(ls.count) + " " + lt.join(" | "));
    // two neighbouring LEDs both inverted can be paired across: the report is never clean
    const two = V.compare(rec, flip(/ZONE-[12] OPTD$/));
    report("aView, two inverted LEDs never give a clean report", two.count.wrong + two.count.missing + two.count.unexpected >= 4 + 7, JSON.stringify(two.count));
    // the whole test in the list twice, the second copy 5 minutes later with up to 0.9 s of jitter: still "almost as good"
    const shift = (cell, ms) => { const m = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})$/.exec(cell); if (!m) return cell;
      const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]) + ms), p = (n, w = 2) => String(n).padStart(w, "0");
      return `${t.getUTCFullYear()}/${p(t.getUTCMonth() + 1)}/${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}.${p(t.getUTCMilliseconds(), 3)}`; };
    const twice = { ...hmi, rows: hmi.rows.concat(hmi.rows.filter((r) => /\.\d{3}$/.test(r[1])).map((r, i) => r.map((c, k) => (k === 1 ? shift(c, 300e3 + ((i * 37) % 19 - 9) * 100) : c)))) };
    const tw = V.compare(rec, twice);
    report("aView, test twice with jitter: a second offset is named", !tw.sure && tw.notes.some((n) => /second clock offset/.test(n)), tw.notes.join(" | "));
    // damaged files end with an error, quickly: a loop in the sector chains, huge counts and sizes, random bytes
    const good = bytes(...A, "hmi_event_list_ds_agile_aview.xls"), dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
    const bad = [];
    { const b = good.slice(); dv(b).setUint32(0x44, 0, true); dv(b).setUint32(0x48, 0xFFFFFFFF, true); bad.push(b); }      // a DIFAT chain with a huge count
    { const b = good.slice(); dv(b).setUint32(0x4C, 0xFFFFFFF0, true); bad.push(b); }                                          // a sector table outside the file
    for (let k = 0; k < 300; k++) { const b = good.slice(); let seed = k * 7919 + 1; for (let j = 0; j < 8; j++) { seed = (seed * 1103515245 + 12345) % 2147483648; b[seed % b.length] = seed & 255; } bad.push(b); }
    const t0 = Date.now(); let crashed = "";
    for (const b of bad) { try { V.xlsRows(b); } catch (e) { if (!(e instanceof Error) || /Maximum call stack|Invalid array length|out of memory/i.test(e.message)) crashed = e.message; } }
    report(".xls: damaged files end with an error, quickly", !crashed && Date.now() - t0 < 10000, (Date.now() - t0) + " ms " + crashed);
    report(".xls: bracketed names are not numbers", V.innerNumber("Feeder (2)") === null && V.innerNumber("Pos (1)") === null && V.innerNumber("INVALID [400.00 kV]") === 400);
  }

  // ---- the library of HMI examples: every folder must give its expected report, and every HMI in the drop-down must have a folder
  const library = path.join(ROOT, "examples", "signal_verification"), folders = fs.readdirSync(library).filter((d) => fs.existsSync(path.join(library, d, "expected.json")));
  for (const dir of folders) {
    const want = JSON.parse(fs.readFileSync(path.join(library, dir, "expected.json"), "utf8")), hmi = V.SOURCES.hmi.find((x) => x.id === want.hmi);
    const got = hmi && V.compare(await scout.readFile(bytes("examples", "signal_verification", dir, want.testFile)), hmi.readFile(bytes("examples", "signal_verification", dir, want.hmiFile)));
    report(`HMI example "${dir}" gives its report`, got && !got.problem && got.sure && same([got.count.steps, got.count.found, got.count.differs, got.count.missing, got.count.wrong], [want.steps, want.found, want.differs, want.missing, want.wrong]) && same(got.signals.map((x) => x.variable), want.variables) && verdicts(got) === want.verdicts && fs.existsSync(path.join(library, dir, "README.md")));
  }
  report("every HMI in the drop-down has an example", V.SOURCES.hmi.every((x) => folders.includes(x.id)));

  // ---- the same report pasted as HTML gives the same test steps as the Excel file
  const rows = await V.xlsxRows(bytes("examples", "signal_verification", "zenon", "test_record_stationscout.xlsx")), x = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = "<html><body>" + rows.map((row) => (row.filter((c) => c !== "").length <= 1 ? `<p>${x(row[0] || "")}</p>` : `<table><tr>${row.map((c) => `<td>${x(c)}</td>`).join("")}</tr></table>`)).join("\n") + "</body></html>";
  report("pasted report equals Excel file", same(scout.readPaste(html, "").steps, record.steps));
  report("pasted plain text equals Excel file", same(scout.readPaste("", rows.map((row) => row.join("\t")).join("\r\n")).steps, record.steps));

  // ---- the same events in another layout: columns moved, comma separated, UTF-8, day first, 24 hours, one more column
  const moved = table.rows.map((row) => { const st = V.stamp(row[0]), t = new Date(V.millis(st, "mdy")), p = (n) => String(n).padStart(2, "0");
    return [row[3], "x", row[2], `${p(t.getUTCDate())}.${p(t.getUTCMonth() + 1)}.${t.getUTCFullYear()} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`, row[4], row[1]].map((c) => (/[, ]$|,/.test(c) ? `"${c}"` : c)).join(","); }).join("\n");
  const table2 = zenon.readFile(new TextEncoder().encode(moved)), r2 = V.compare(record, table2);
  report("another layout: read and same result", same([table2.encoding, table2.separator], ["UTF-8", "comma"]) && same(r2.roles, ["value", "", "variable", "time", "", "text"]) && verdicts(r2) === verdicts(r) && same(r2.signals.map((s) => s.variable), r.signals.map((s) => s.variable)));

  // ---- the same test in the list twice, one day apart: the tool takes the nearer one and says it is not sure
  const twice = table.rows.concat(table.rows.filter((row) => /Pos_ST/.test(row[2])).map((row) => [row[0].replace("12/12/", "12/11/")].concat(row.slice(1))));
  const r3 = V.compare(record, { ...table, rows: twice });
  report("test in the list twice: says so", !r3.sure && r3.notes.some((n) => /second clock offset/.test(n)) && Math.abs(r3.offset.ms - r.offset.ms) < 1000);

  // ---- made-up files: measurements
  const recA = paste("synthetic_measurements_record.html"), tabA = zenon.readFile(bytes("tests", "fixtures", "synthetic_measurements_hmi.txt")), a = V.compare(recA, tabA);
  report("measurements: read", recA.steps.length === 8 && same([tabA.encoding, tabA.separator], ["UTF-8", "tab"]) && same(a.roles, ["time", "variable", "ident", "value", "field", ""]) && a.order === "dmy", a.problem || "");
  report("measurements: offset of one hour less 3 s", Math.abs(a.offset.ms - 3597300) < 5 && a.res === 1 && V.seconds(a.offset.ms) === "59 min 57 s", V.seconds(a.offset.ms));
  report("measurements: decimal comma, pairing by reference", same(a.signals.map((s) => [s.variable, s.byIdent]), [["BAY1_U_L1", true], ["BAY1_I_L1", true]]) && verdicts(a) === "ffff ffwf");
  report("measurements: number tolerance", verdicts(V.compare(recA, tabA, { rel: 0.05 })) === "ffff ffff");
  report("measurements: two time columns, asks", !a.sure && a.hasField && a.notes.some((n) => /two time columns/i.test(n)));
  const swapped = V.compare(recA, tabA, { roles: ["field", "variable", "ident", "value", "time", ""] });
  report("measurements: columns set by hand", !swapped.problem && Math.abs(swapped.offset.ms - 12) < 5 && verdicts(swapped) === "ffff ffwf");

  // ---- made-up files: single points, two IEDs, a failed step, a signal that is not in the HMI
  const recB = paste("synthetic_two_ieds_record.html"), tabB = zenon.readFile(bytes("tests", "fixtures", "synthetic_two_ieds_hmi.txt")), b = V.compare(recB, tabB);
  report("two IEDs: read", same([...new Set(recB.steps.map((s) => s.ied))], ["K1A1", "K2A1"]) && recB.steps.filter((s) => s.failed).length === 1 && same([tabB.encoding, tabB.separator], ["Windows ANSI", "semicolon"]) && tabB.rows[0][2] === "Störung Kommunikation");
  report("two IEDs: columns in another order", same(b.roles, ["value", "variable", "text", "time"]) && b.order === "dmy", b.problem || "");
  report("two IEDs: HMI clock behind", b.offset.ms < -124000 && b.offset.ms > -126000 && /earlier/.test(b.findings.find((f) => f.kind === "info").title), V.seconds(b.offset.ms));
  report("two IEDs: verdicts", same(b.signals.map((s) => s.variable), ["K1_TRIP", "K1_GAS", "K2_START", null]) && verdicts(b) === "df fw fm mm" && b.count.failed === 1);
  report("two IEDs: findings", ["did not appear in the HMI event list at all", "appeared in the HMI with another text", "differs in capital letters", "did not pass in the test set"].every((t) => b.findings.some((f) => f.title.includes(t))));
  const forced = V.compare(recB, tabB, { pairs: { [recB.steps[6].key]: "K9_OTHER" } });
  report("pairing set by hand", forced.signals[3].variable === "K9_OTHER" && forced.signals[3].forced && same(forced.signals.slice(0, 3).map((s) => s.variable), ["K1_TRIP", "K1_GAS", "K2_START"]));

  // ---- layouts that once went wrong
  const mini = (names, head) => { const rows = [["Test results"], ["IED1 - unit"]], lines = head ? ["Time;Text;Variable"] : [];
    names.forEach((name, i) => ["On", "Off"].forEach((v, k) => { const t = Date.UTC(2026, 5, 1, 8, 0, 10 * i + 5 * k);
      rows.push(["S" + i, new Date(t).toISOString().replace("T", " "), v, v], [`IED1LD0/GGIO${i + 1}.Ind`]); lines.push(`${new Date(t + 4000).toISOString().slice(0, 19).replace("T", " ")};${v};${name}`); }));
    return V.compare(V.readTestRows(rows), zenon.readFile(new TextEncoder().encode(lines.join("\r\n")))); };
  const m1 = mini(["IED1LD0/GGIO1.Ind", "IED1LD0/GGIO2.Ind", "IED1LD0/GGIO3.Ind"]);
  report("variable names that are the references", !m1.problem && verdicts(m1) === "ff ff ff" && m1.signals.every((s) => s.byIdent) && same(m1.roles, ["time", "text", "variable"]));
  const m2 = mini(["110kV_Q0", "110kV_Q1", "110kV_Q2"]);
  report("variable names that start with a number", !m2.problem && verdicts(m2) === "ff ff ff" && same(m2.roles, ["time", "text", "variable"]));
  const m3 = mini(["A", "B"], true);
  report("a heading line in a short file", !m3.problem && verdicts(m3) === "ff ff");
  const m4 = mini(["A"]);
  report("one signal with two steps", !m4.problem && verdicts(m4) === "ff" && Math.abs(m4.offset.ms - 4000) < 5);
  report("numbers", same(["63,5", "1.234,5", "1,234.5", "12 kV", "50 %", "110kV_Bay", "10:49", "1.2.3", "-0.5", ""].map(V.number), [63.5, 1234.5, 1234.5, 12, 50, null, null, null, -0.5, null]));
  report("a date order that does not fit is not used", verdicts(V.compare(recB, tabB, { order: "mdy" })) === verdicts(b));
  const big = { rows: [["Test results"], ["IED1 - unit"]], ev: [] };
  for (let i = 0; i < 300; i++) ["Closed", "Open", "Intermediate", "Bad state", "Closed"].forEach((v, k) => { const t = Date.UTC(2026, 5, 1, 8, 0, 0) + (i * 5 + k) * 1500;
    big.rows.push(["S" + i, new Date(t).toISOString().replace("T", " "), v, v], [`IED1LD0/CSWI${i}.Pos`]); if (k !== 2) big.ev.push([new Date(t - 3600e3 - 20000).toISOString().slice(0, 19).replace("T", " "), v, "V" + i]); });
  const started = Date.now(), rBig = V.compare(V.readTestRows(big.rows), { rows: big.ev, width: 3 });
  report("300 signals: right and fast", rBig.signals.every((s, i) => s.variable === "V" + i && s.score === 4) && rBig.sure && rBig.offset.ms < -3619000 && Date.now() - started < 10000, `${Date.now() - started} ms`);

  // ---- the video links: every name used in the page exists in web/videos.js, and a missing address gives no link
  const Videos = require("../web/videos.js"), pageHtml = fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8");
  const wanted = [...pageHtml.matchAll(/data-video="([^"]+)"/g)].flatMap((m) => m[1].split("|")).concat(V.SOURCES.testset.concat(V.SOURCES.hmi).map((x) => x.video).filter(Boolean), ["signal", "logic", "playlist"]);
  const known = (name) => { const [v, c] = name.split(":"); return !!Videos.LIST[v] && (!c || !!(Videos.LIST[v].chapters && Videos.LIST[v].chapters[c])); };
  report("video links: every name is known", wanted.length >= 9 && wanted.every(known), wanted.filter((n) => !known(n)).join(" "));
  report("video links: addresses and chapter times", Videos.seconds("1:09") === 69 && Videos.seconds("1:02:03") === 3723 && Videos.address("logic").startsWith("https://youtu.be/") && Videos.address("nothing") === "" && Videos.first("nothing|playlist") === Videos.LIST.playlist.url &&
    (Videos.LIST.signal.url ? Videos.address("signal:export-button") === Videos.LIST.signal.url + (Videos.LIST.signal.url.includes("?") ? "&" : "?") + "t=175" : Videos.address("signal:export-button") === "" && Videos.first("signal|playlist") === Videos.LIST.playlist.url));

  const keep = Videos.LIST.signal.url, built = (url) => { Videos.LIST.signal.url = url; return [Videos.address("signal"), Videos.address("signal:export-button"), Videos.first("signal|playlist")]; };
  const short = built("https://youtu.be/abc"), long = built("https://www.youtube.com/watch?v=abc"), none = built("");
  Videos.LIST.signal.chapters.bad = "2.55x"; const bad = (Videos.LIST.signal.url = "https://youtu.be/abc", Videos.address("signal:bad")); delete Videos.LIST.signal.chapters.bad; Videos.LIST.signal.url = keep;
  report("video links: with and without an address", same(short, ["https://youtu.be/abc", "https://youtu.be/abc?t=175", "https://youtu.be/abc"]) && long[1] === "https://www.youtube.com/watch?v=abc&t=175" && same(none, ["", "", Videos.LIST.playlist.url]) && bad === "");

  // ---- problems the user can fix
  report("no time column: says so", /date and time/.test(V.compare(record, { rows: [["a", "b"], ["c", "d"]], width: 2 }).problem || ""));
  report("no test steps: says so", /No test steps/.test(V.compare({ steps: [], warnings: [] }, table).problem || ""));

  // ---- the downloads
  const sheet = V.reportTable(r), book = V.xlsxFile([["Summary", V.summaryTable(r, { testName: "a.xlsx", hmiName: "b.txt", reading: "" })], ["Steps", sheet]]);
  const back = await V.xlsxRows(V.xlsxFile([["Steps", sheet]]));
  report("Excel download can be read back", (await V.unzip(book)).size === 6 && same(back, sheet.map((row) => { const out = row.map(String); while (out[out.length - 1] === "") out.pop(); return out; })));
  const text = V.csv(sheet);
  report("CSV cells cannot become formulas", V.csv([["=1+1", -0.5, "@x"]]).includes("'=1+1,-0.5,'@x"));
  report("CSV download", text.charCodeAt(0) === 0xFEFF && text.trim().split("\r\n").length === 21 && text.includes('"Open ",0,') && text.includes("Missing in HMI"));

  console.log(ok ? "ALL OK" : "PROBLEMS FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
