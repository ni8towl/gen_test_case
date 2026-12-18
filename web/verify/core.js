"use strict";
// Signal verification: the logic.
// Compares the record of a test set (what was sent, and when) with the event list of an HMI
// (what the HMI recorded). It works out by itself how the HMI file is laid out, how far the two
// clocks are apart, and which HMI variable belongs to which tested signal. No other library is used.
// The file readers for each tool are in web/verify/sources. This file never sees a vendor format.
const Verify = (() => {
  const SOURCES = { testset: [], hmi: [] };
  const register = (source) => SOURCES[source.side].push(source);

  // ------------------------------------------------------------ text files
  const ENCODING_NAMES = { "utf-16le": "UTF-16", "utf-16be": "UTF-16, big endian", "utf-8": "UTF-8", "windows-1252": "Windows ANSI" };
  // Finds the encoding from the bytes: a byte order mark, the pattern of zero bytes, or a UTF-8 check.
  function decode(bytes, forced) {
    let enc = forced || "";
    if (enc) { /* the user chose it */ }
    else if (bytes[0] === 0xFF && bytes[1] === 0xFE) enc = "utf-16le";
    else if (bytes[0] === 0xFE && bytes[1] === 0xFF) enc = "utf-16be";
    else if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) enc = "utf-8";
    else {
      const n = Math.min(bytes.length, 4000); let odd = 0, even = 0;
      for (let i = 0; i < n; i++) if (bytes[i] === 0) { if (i % 2) odd++; else even++; }
      if (odd > n / 4) enc = "utf-16le"; else if (even > n / 4) enc = "utf-16be";
    }
    if (!enc) { try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: ENCODING_NAMES["utf-8"] }; } catch (e) { enc = "windows-1252"; } }
    return { text: new TextDecoder(enc).decode(bytes), encoding: ENCODING_NAMES[enc] };
  }
  const SEPARATORS = [[";", "semicolon"], ["\t", "tab"], ["|", "bar"], [",", "comma"]];
  function splitLine(line, sep) {
    if (!line.includes('"')) return line.split(sep);
    const out = []; let cell = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) { if (ch === '"') { if (line[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch; }
      else if (ch === '"' && cell === "") quoted = true; else if (ch === sep) { out.push(cell); cell = ""; } else cell += ch;
    }
    out.push(cell); return out;
  }
  // Splits a text file into rows and cells. The separator is the one that gives the same number of cells on most lines.
  function delimited(text, forced) {
    const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim() !== "");
    let best = null;
    for (const [sep, name] of SEPARATORS.filter((x) => !forced || x[1] === forced)) {
      const counts = new Map();
      for (const l of lines) { const n = l.split(sep).length - 1; counts.set(n, (counts.get(n) || 0) + 1); }
      let mode = 0, hits = 0;
      for (const [n, c] of counts) if (n > 0 && c > hits) { mode = n; hits = c; }
      if (hits && (!best || hits > best.hits || (hits === best.hits && mode > best.mode))) best = { sep, name, hits, mode };
    }
    const sep = best ? best.sep : ";";
    const rows = lines.map((l) => splitLine(l, sep));
    const width = Math.max(0, ...rows.map((r) => r.length));
    for (const r of rows) while (r.length < width) r.push("");
    return { rows, separator: best ? best.name : "none", width };
  }

  // ------------------------------------------------------------ date and time
  const YMD = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[T ,]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,7}))?)?\s*(AM|PM)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
  const XYZ = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})[T ,]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,7}))?)?\s*(AM|PM)?$/i;
  // The minutes a time zone mark is ahead of UTC: "Z" 0, "+01:00" 60, "-0530" -330, no mark 0.
  function zoneMinutes(mark) {
    const z = /^([+-])(\d{2}):?(\d{2})$/.exec(mark || "");
    return z ? (z[1] === "-" ? -1 : 1) * (+z[2] * 60 + +z[3]) : 0;
  }
  // Reads a date and time cell. The result keeps the two leading numbers apart when the order (day or month first) is open.
  function stamp(cell) {
    const s = String(cell).trim().replace(/\b([ap])\.m\./i, "$1m");
    let m = YMD.exec(s);
    if (m) return { fixed: true, y: +m[1], a: +m[2], b: +m[3], h: +m[4], mi: +m[5], s: +(m[6] || 0), frac: m[7] || "", ap: (m[8] || "").toUpperCase(), zone: !!m[9], offset: zoneMinutes(m[9]) };
    m = XYZ.exec(s);
    if (m) return { fixed: false, y: m[3].length === 2 ? 2000 + +m[3] : +m[3], a: +m[1], b: +m[2], h: +m[4], mi: +m[5], s: +(m[6] || 0), frac: m[7] || "", ap: (m[8] || "").toUpperCase(), zone: false };
    return null;
  }
  // Milliseconds of a stamp, read as written, with no time zone applied. order: "ymd", "mdy" or "dmy".
  function millis(st, order) {
    const month = st.fixed || order === "mdy" ? st.a : st.b, day = st.fixed || order === "mdy" ? st.b : st.a;
    let h = st.h;
    if (st.ap === "PM" && h < 12) h += 12; else if (st.ap === "AM" && h === 12) h = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || h > 23) return NaN;
    return Date.UTC(st.y, month - 1, day, h, st.mi, st.s) + Math.round(+("0." + (st.frac || "0")) * 1000);
  }
  const p2 = (n) => String(n).padStart(2, "0");
  function clock(ms, withMs) { const d = new Date(ms); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}` + (withMs ? "." + String(d.getUTCMilliseconds()).padStart(3, "0") : ""); }
  function day(ms) { const d = new Date(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; }

  // ------------------------------------------------------------ values
  const norm = (s) => String(s).trim().replace(/\s+/g, " ").toLowerCase();
  const NUMBER = /^([-+]?(?:\d[\d.,]*|[.,]\d+)(?:e[-+]?\d+)?)(?:\s+[A-Za-z\u00b5\u03a9\u00b0%/]{1,6}|\s?[%\u00b0][A-Za-z]?)?$/;
  // A number written with a decimal point or a decimal comma, with or without a unit after a space. Otherwise null.
  // "1.234,5" and "1,234.5" are read with the last mark as the decimal mark. A name such as "110kV_Bay" is not a number.
  function number(s) {
    const m = NUMBER.exec(String(s).trim()); if (!m) return null;
    let t = m[1]; const dot = t.lastIndexOf("."), comma = t.lastIndexOf(",");
    if (dot >= 0 && comma >= 0) t = dot > comma ? t.replace(/,/g, "") : t.replace(/\./g, "").replace(",", ".");
    else if ((t.match(/[.,]/g) || []).length > 1) return null;
    else t = t.replace(",", ".");
    const n = Number(t); return isNaN(n) ? null : n;
  }
  // The number in a text such as "NORM [400.00 kV]" or "LIML [0.00 Hz]": an HMI that writes a state word, then the
  // measured value and its unit in brackets. Only that form counts, so a name such as "Bay 2" is never read as a number.
  // Only square brackets count: "Feeder (2)" or "Pos (1)" are names. The state word is kept, so the report can show it.
  const BRACKETED = /^([A-Za-z_]*(?:\s+[A-Za-z_]+)*)\s*\[\s*([-+]?(?:\d[\d.,]*|[.,]\d+)(?:e[-+]?\d+)?)\s*[A-Za-z\u00b5\u03a9\u00b0%/]{0,6}\s*\]$/i;
  function innerNumber(s) { const m = BRACKETED.exec(String(s).trim()); return m ? number(m[2]) : null; }
  const stateWord = (s) => { const m = BRACKETED.exec(String(s).trim()); return m ? m[1].trim() : ""; };
  // Words an HMI may write for a binary state the test set writes as True or False.
  const BOOLEAN = { true: ["on", "true"], false: ["off", "false"] };
  const sameState = (hmi, sent) => !!BOOLEAN[sent] && BOOLEAN[sent].includes(hmi);
  // Whether an HMI cell shows a value the test set sent: the same text, an ON/OFF state word, the same number, or the
  // number in brackets. Used to find the columns as well as to pair the steps, so the two never disagree.
  const showsValue = (cell, stepNorm, stepNum, rel) => {
    const n = norm(cell); if (n !== "" && (n === stepNorm || sameState(n, stepNorm))) return true;
    if (stepNum === null) return false;
    const x = number(cell) !== null ? number(cell) : innerNumber(cell);
    return x !== null && numbersEqual(x, stepNum, rel);
  };
  const numbersEqual = (a, b, rel) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b)) + 1e-12;
  const alnum = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  // Says in words how two texts differ when they are the same apart from spaces and capital letters.
  function textDifference(hmi, sent) {
    if (sameState(norm(hmi), norm(sent))) return `stands for "${sent.trim()}"`;
    if (hmi.trim() === sent.trim()) return hmi !== hmi.trimEnd() && hmi === hmi.trimStart() ? "has a space at the end" : hmi !== hmi.trimStart() && hmi === hmi.trimEnd() ? "has a space at the start" : "has spaces at the start and the end";
    if (hmi.trim().toLowerCase() === sent.trim().toLowerCase()) return "differs in capital letters";
    return "differs in its spaces";
  }

  // ------------------------------------------------------------ the test record
  // A time of the test record: UTC ("Z"), local time with its offset ("+01:00", set in StationScout under User
  // settings, Time), or no mark. Every time is turned into UTC with its own mark, so both settings give the same steps.
  const WHOLE_STAMP = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\s*(?:Z|[+-]\d{2}:?\d{2})?$/, INNER_STAMP = /\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\s*(?:Z|[+-]\d{2}:?\d{2})?/;
  const utc = (st) => millis(st, "ymd") - st.offset * 60000;
  const REFERENCE = /^[A-Za-z0-9_]+\/[A-Za-z0-9_.$]+$/;
  // Reads the rows of a test report into test steps. It goes by content, not by fixed row numbers or heading words:
  // a step is a row with a time stamp and a value, and the line under it is the IEC 61850 reference of the signal.
  function readTestRows(rows) {
    const steps = [], meta = {}, singles = [], warnings = [];
    let pending = null, assessed = null, testCase = "", noZone = false, noValue = 0;
    for (const raw of rows) {
      const row = raw.map((c) => String(c == null ? "" : c).replace(/ /g, " ").trim());
      while (row.length && row[row.length - 1] === "") row.pop();
      if (!row.length) continue;
      const at = row.findIndex((c) => WHOLE_STAMP.test(c));
      if (at >= 1 && row.length >= at + 2) {
        const st = stamp(row[at]); if (!st.zone) noZone = true;
        pending = { ied: "", iedText: "", testCase, label: row[at - 1], ref: "", time: utc(st), value: row[at + 1], expected: row[at + 2] || "",
          result: assessed ? assessed.result : "", assessed: assessed ? assessed.time : NaN, n: steps.length + 1 };
        steps.push(pending); continue;
      }
      if (row.length === 2 && /:$/.test(row[0]) && !steps.length) { meta[row[0].replace(/:$/, "")] = row[1]; continue; }
      if (at >= 1 && !/:$/.test(row[at - 1])) noValue++;
      if (row.length !== 1) continue;
      const line = row[0];
      if (pending && REFERENCE.test(line)) {
        pending.ref = line;
        const owner = singles.slice().reverse().find((s) => s.token.length > 1 && line.startsWith(s.token));
        if (owner) { pending.ied = owner.token; pending.iedText = owner.line; }
        pending = null; continue;
      }
      pending = null;
      const inner = INNER_STAMP.exec(line);
      if (inner) {                               // the line above a step: value, time of the assessment, result
        const parts = line.split(/\s[–—-]\s/), last = parts[parts.length - 1];
        assessed = { time: utc(stamp(inner[0])), result: INNER_STAMP.test(last) ? "" : last };
        continue;
      }
      const tc = /^Test case\s+(.+)$/i.exec(line);
      if (tc) { testCase = tc[1].replace(/\s[–—-]\s[^–—-]+$/, ""); continue; }
      singles.push({ line, token: line.split(/\s/)[0] });
    }
    for (const s of steps) {
      s.failed = /fail|error/i.test(s.result) || (s.expected !== "" && s.expected !== s.value);
      s.key = s.ref ? s.ied + "|" + s.ref : "label|" + s.label;
      s.norm = norm(s.value); s.num = number(s.value);
    }
    if (noValue) warnings.push(`${noValue} ${noValue === 1 ? "row" : "rows"} of the test record ${noValue === 1 ? "has" : "have"} a time and no value. ${noValue === 1 ? "It was" : "They were"} left out.`);
    if (noZone) warnings.push("Some times in the test record have no time zone mark. They are read as UTC.");
    return { steps, meta, warnings, software: meta["Software version"] || "" };
  }

  // ------------------------------------------------------------ how the HMI file is laid out
  const ROLES = [["time", "Time (HMI)"], ["field", "Time (field)"], ["text", "Text"], ["variable", "Variable"], ["value", "Value"], ["ident", "Identification"], ["", "Not used"]];
  // What every column holds, measured on the content: time stamps, numbers, test values, references.
  function columnFacts(table, record) {
    const sent = new Set(record.steps.map((s) => norm(s.value))), sentNumbers = record.steps.map((s) => number(s.value)).filter((n) => n !== null);
    const refs = [...new Set(record.steps.map((s) => alnum(s.ref)).filter((r) => r.length >= 6))];
    const facts = [];
    for (let c = 0; c < table.width; c++) {
      const f = { filled: 0, stamps: 0, open: 0, aBig: false, bBig: false, frac: false, numbers: 0, found: new Set(), refs: 0 };
      const seen = new Set(), seenNumbers = []; let lead = 0;
      for (let r = 0; r < table.rows.length; r++) {
        const cell = table.rows[r][c]; if (cell.trim() === "") continue;
        f.filled++;
        const st = stamp(cell);
        if (!st && r === lead && lead < 2) lead++;          // up to two heading lines above the events
        if (st) { f.stamps++; if (!st.fixed) { f.open++; if (st.a > 12) f.aBig = true; if (st.b > 12) f.bBig = true; } if (st.frac) f.frac = true; continue; }
        seen.add(norm(cell)); const n = number(cell); if (n !== null) { f.numbers++; seenNumbers.push(n); } else { const b = innerNumber(cell); if (b !== null) seenNumbers.push(b); }
        if (refs.length) { const a = alnum(cell); if (a.length >= 6 && refs.some((r) => a.includes(r) || r.includes(a))) f.refs++; }
      }
      f.isTime = f.stamps > 0 && f.filled >= table.rows.length / 2 && f.stamps >= (f.filled - lead) * 0.9;
      for (const s of record.steps) { const n = number(s.value); if (seen.has(norm(s.value)) || (BOOLEAN[norm(s.value)] || []).some((w) => seen.has(w)) || (n !== null && seenNumbers.some((x) => numbersEqual(x, n, 0.001)))) f.found.add(s.n); }
      f.orders = !f.open ? ["ymd"] : f.aBig && !f.bBig ? ["dmy"] : f.bBig && !f.aBig ? ["mdy"] : ["mdy", "dmy"];
      facts.push(f);
    }
    return { facts, sent, numeric: sentNumbers.length > record.steps.length / 2 };
  }

  // ------------------------------------------------------------ pairing and clock offset
  // Best one to one choice in a table of scores (the Hungarian method). gain[i][j]: score of row i with column j.
  function assign(gain) {
    const n = gain.length, m = Math.max(n, gain[0] ? gain[0].length : 0);
    const cost = (i, j) => (j < gain[i].length ? -gain[i][j] : 0);
    const u = new Array(n + 1).fill(0), v = new Array(m + 1).fill(0), p = new Array(m + 1).fill(0), way = new Array(m + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const min = new Array(m + 1).fill(Infinity), used = new Array(m + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let delta = Infinity, j1 = 0;
        for (let j = 1; j <= m; j++) if (!used[j]) { const cur = cost(i0 - 1, j - 1) - u[i0] - v[j]; if (cur < min[j]) { min[j] = cur; way[j] = j0; } if (min[j] < delta) { delta = min[j]; j1 = j; } }
        for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else min[j] -= delta;
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const out = new Array(n).fill(-1);
    for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
    return out;
  }
  // The same choice, made apart for every group of rows and columns that have a score with each other. Most scores are zero, so the groups are small.
  function assignParts(gain, m) {
    const n = gain.length, root = Array.from({ length: n + m }, (_, i) => i), out = new Array(n).fill(-1);
    const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (gain[i][j] > 0) root[find(i)] = find(n + j);
    const parts = new Map();
    for (let i = 0; i < n + m; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, { rows: [], cols: [] }); if (i < n) parts.get(r).rows.push(i); else parts.get(r).cols.push(i - n); }
    for (const { rows, cols } of parts.values()) {
      if (!rows.length || !cols.length) continue;
      assign(rows.map((i) => cols.map((j) => gain[i][j]))).forEach((c, k) => { if (c >= 0 && c < cols.length) out[rows[k]] = cols[c]; });
    }
    return out;
  }
  const TIME_ONLY = 0.4;                         // weight of an HMI event at the right time with another text
  function sameValue(step, ev, rel) {
    if (ev.norm !== "" && (ev.norm === step.norm || sameState(ev.norm, step.norm))) return true;
    return step.num !== null && ((ev.num !== null && numbersEqual(ev.num, step.num, rel)) || (ev.textNum !== null && numbersEqual(ev.textNum, step.num, rel)));
  }
  function firstAtOrAfter(evs, t) { let lo = 0, hi = evs.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (evs[mid].t < t) lo = mid + 1; else hi = mid; } return lo; }
  // Lines the steps of one signal up with the events of one HMI variable, for one clock offset.
  // A value is taken only from an event that is about as close in time as any other event showing another value sent
  // for the same signal: when a step finds its value only clearly farther away, the nearer event is its own. So a
  // signal shown the wrong way round (True as OFF, False as ON, steps 1.6 s apart) is reported, not paired across.
  function line(steps, evs, off, tol, rel) {
    const links = new Array(steps.length).fill(null), used = new Set(), margin = tol / 4; let score = 0;
    for (const byValue of [true, false]) for (let k = 0; k < steps.length; k++) {
      if (links[k]) continue;
      const want = steps[k].time + off; let best = -1, near = -1;
      for (let i = firstAtOrAfter(evs, want - tol); i < evs.length && evs[i].t <= want + tol; i++) {
        if (used.has(i)) continue;
        if (near < 0 || Math.abs(evs[i].t - want) < Math.abs(evs[near].t - want)) near = i;
        if (byValue && !sameValue(steps[k], evs[i], rel)) continue;
        if (best < 0 || Math.abs(evs[i].t - want) < Math.abs(evs[best].t - want)) best = i;
      }
      // only a nearer event that shows another value sent for this signal counts: a second update of a measured value
      // or a coarse HMI clock never moves a step off its value
      if (byValue && best >= 0 && Math.abs(evs[near].t - want) + margin < Math.abs(evs[best].t - want)
        && steps.some((other) => other.norm !== steps[k].norm && sameValue(other, evs[near], rel)) && !sameValue(steps[k], evs[near], rel)) best = -1;
      // a link counts a little less the farther it is from its step, so of two clock offsets that explain as many
      // steps, the one that puts the events on their steps wins over one that leaves them all a second away
      if (best >= 0) { used.add(best); links[k] = { ev: evs[best], byValue }; score += (byValue ? 1 : TIME_ONLY) * (1 - 0.25 * Math.min(1, Math.abs(evs[best].t - want) / tol)); }
    }
    return { links, score, used };
  }
  // For one layout of the HMI file: finds the clock offset and the pairing that explain the most test steps together.
  function solve(signals, groups, o) {
    const names = [...groups.keys()], RANGE = 26 * 3600e3, BIN = 500;
    const count = (valueOnly) => {
      const bins = new Map();
      for (const sig of signals) for (const st of sig.steps) for (const name of names) for (const ev of groups.get(name)) {
        const d = ev.t - st.time; if (Math.abs(d) > RANGE || (valueOnly && !sameValue(st, ev, o.rel))) continue;
        const b = Math.round(d / BIN); bins.set(b, (bins.get(b) || 0) + 1);
      }
      return bins;
    };
    let bins = count(true);
    if ([...bins.values()].reduce((a, b) => a + b, 0) < 3) { const byValue = bins; bins = count(false); for (const [b, n] of byValue) bins.set(b, (bins.get(b) || 0) + 3 * n); }
    const ranked = [...bins.keys()].map((b) => [b, bins.get(b) + (bins.get(b - 1) || 0) + (bins.get(b + 1) || 0)]).sort((x, y) => y[1] - x[1] || Math.abs(x[0]) - Math.abs(y[0]));
    const picks = [];
    for (const [b] of ranked) { if (picks.length >= 24) break; if (!picks.some((q) => Math.abs(q - b) <= 2)) picks.push(b); }
    const score = (off) => {
      const live = names.filter((name) => { if (o.pairs && Object.values(o.pairs).includes(name)) return true; const evs = groups.get(name), i = firstAtOrAfter(evs, o.first + off - o.tol); return i < evs.length && evs[i].t <= o.last + off + o.tol; });
      const gain = signals.map((sig) => live.map((name) => {
        if (o.pairs && o.pairs[sig.key] !== undefined) return o.pairs[sig.key] === name ? 1e6 : 0;
        const evs = groups.get(name), from = firstAtOrAfter(evs, sig.steps[0].time + off - o.tol);
        if (from >= evs.length || evs[from].t > sig.steps[sig.steps.length - 1].time + off + o.tol) return 0;
        const s = line(sig.steps, evs, off, o.tol, o.rel).score;
        return s + (s > 0 && sig.ident && evs.ident.has(sig.ident) ? sig.steps.length : 0);
      }));
      const pick = assignParts(gain, live.length);
      let total = 0; const chosen = signals.map((sig, i) => { const j = pick[i]; if (j < 0 || j >= live.length || gain[i][j] <= 0) return null; total += gain[i][j] >= 1e6 ? 0 : gain[i][j]; return live[j]; });
      return { off, total, chosen, live, gain };
    };
    let best = null, second = null;
    for (const b of picks) {
      let r = score(b * BIN);
      const diffs = [];
      signals.forEach((sig, i) => { if (r.chosen[i]) line(sig.steps, groups.get(r.chosen[i]), r.off, o.tol, o.rel).links.forEach((l, k) => { if (l && l.byValue) diffs.push(l.ev.t - sig.steps[k].time); }); });
      if (diffs.length) { diffs.sort((x, y) => x - y); const fine = score(Math.round((diffs[diffs.length >> 1] + diffs[(diffs.length - 1) >> 1]) / 2)); if (fine.total >= r.total) { r = fine; r.diffs = diffs; } else r.diffs = diffs; }
      if (!best || r.total > best.total + 1e-9 || (Math.abs(r.total - best.total) <= 1e-9 && Math.abs(r.off) < Math.abs(best.off))) { if (best && Math.abs(best.off - r.off) > 2 * o.tol) second = best; best = r; }
      else if (Math.abs(best.off - r.off) > 2 * o.tol && (!second || r.total > second.total)) second = r;
    }
    return best ? { ...best, second } : { off: 0, total: 0, chosen: signals.map(() => null), live: [], gain: signals.map(() => []), second: null };
  }

  // ------------------------------------------------------------ the comparison
  // record: from readTestRows. table: {rows, width} of the HMI file. opts: {tol (s), rel, roles, order, pairs}.
  // Returns everything the report shows, or {problem: text for the user}.
  function compare(record, table, opts = {}) {
    const tol = (opts.tol || 2) * 1000, rel = opts.rel === undefined ? 0.001 : opts.rel;
    if (!record.steps.length) return { problem: "No test steps were found in the test record." };
    if (!table.rows.length) return { problem: "The HMI event list is empty." };
    const { facts, numeric } = columnFacts(table, record), cols = facts.map((_, c) => c);
    const evidence = [], total = record.steps.length;
    let roles;
    if (opts.roles) roles = opts.roles.slice();
    else {
      roles = cols.map(() => "");
      const times = cols.filter((c) => facts[c].isTime);
      if (times.length) roles[times[0]] = "time";
      if (times.length > 1) roles[times[1]] = "field";
      const free = () => cols.filter((c) => roles[c] === "" && !facts[c].isTime);
      const byFound = free().filter((c) => facts[c].found.size).sort((x, y) => facts[y].found.size - facts[x].found.size || x - y);
      const isNumbers = (c) => facts[c].numbers >= facts[c].filled * 0.8 && facts[c].filled > 0;
      if (numeric) { if (byFound.length) roles[byFound[0]] = "value"; const t = free().filter((c) => !isNumbers(c) && facts[c].found.size)[0]; if (t !== undefined) roles[t] = "text"; }
      else {
        if (byFound.length) roles[byFound[0]] = "text";
        const v = free().filter(isNumbers).sort((x, y) => facts[y].filled - facts[x].filled || x - y)[0]; if (v !== undefined) roles[v] = "value";
      }
    }
    // A column that holds the IEC 61850 references of the test record. It may also be the variable column itself.
    const refCol = opts.roles ? roles.indexOf("ident") : cols.filter((c) => roles[c] === "" && !facts[c].isTime && facts[c].refs > 0).sort((x, y) => facts[y].refs - facts[x].refs || x - y).concat([-1])[0];
    const col = (role) => roles.indexOf(role), timeCol = col("time");
    if (timeCol < 0) return { problem: "No column with a date and time was found in the HMI event list.", roles, facts };
    const main = col("text") >= 0 ? col("text") : col("value");

    const signals = []; const byKey = new Map();
    for (const s of record.steps) {
      if (!byKey.has(s.key)) { const sig = { key: s.key, label: s.label, ref: s.ref, ied: s.ied, iedText: s.iedText, ident: alnum(s.ref).length >= 6 ? alnum(s.ref) : "", steps: [] }; byKey.set(s.key, sig); signals.push(sig); }
      byKey.get(s.key).steps.push(s);
    }
    for (const sig of signals) sig.steps.sort((a, b) => a.time - b.time);
    // A short name for lists and the grid: the part of the label before the colon when that is enough to tell the signals apart.
    const head = (sig) => sig.label.split(/:\s/)[0], once = (f) => new Set(signals.map(f)).size === signals.length;
    const naming = once(head) ? head : once((s) => s.ied + " " + head(s)) ? (s) => s.ied + " " + head(s) : (s) => s.label;
    for (const sig of signals) sig.short = naming(sig) || sig.label;
    const first = Math.min(...record.steps.map((s) => s.time)), last = Math.max(...record.steps.map((s) => (s.assessed > s.time ? s.assessed : s.time)));

    // The events, for one reading of the dates and one choice of the variable column.
    const build = (order, varCol) => {
      const groups = new Map(), all = [];
      table.rows.forEach((row, r) => {
        const st = stamp(row[timeCol]); if (!st) return;
        const t = millis(st, order); if (isNaN(t)) return;
        const text = col("text") >= 0 ? row[col("text")] : "", value = col("value") >= 0 ? row[col("value")] : "";
        const variable = varCol >= 0 ? row[varCol].trim() : "";
        const ev = { t, row: r, text, norm: norm(text), textNum: number(text) !== null ? number(text) : innerNumber(text), value, num: number(value) !== null ? number(value) : innerNumber(value), variable, ident: refCol >= 0 && refCol !== varCol ? row[refCol] : variable };
        const f = col("field") >= 0 ? stamp(row[col("field")]) : null; ev.field = f ? millis(f, facts[col("field")].orders.includes(order) ? order : facts[col("field")].orders[0]) : NaN;
        if (varCol >= 0 && ev.variable === "") return;
        all.push(ev);
        if (!groups.has(ev.variable)) { const g = []; g.ident = new Set(); groups.set(ev.variable, g); }
        const g = groups.get(ev.variable); g.push(ev);
        const id = alnum(ev.ident), fromColumn = refCol >= 0 && refCol !== varCol;
        if (id) for (const sig of signals) if (sig.ident && (id.includes(sig.ident) || (fromColumn && id.length >= 6 && sig.ident.includes(id)))) g.ident.add(sig.ident);
      });
      for (const g of groups.values()) g.sort((a, b) => a.t - b.t);
      return { groups, all };
    };
    const orders = opts.order && facts[timeCol].orders.includes(opts.order) ? [opts.order] : facts[timeCol].orders;
    let varCols;
    if (opts.roles) varCols = [col("variable")];
    else {
      const relevant = table.rows.filter((row) => main >= 0 && row[main].trim() !== "" && record.steps.some((s) => showsValue(row[main], s.norm, s.num, rel)));
      varCols = cols.filter((c) => roles[c] === "" && !facts[c].isTime && relevant.length && relevant.filter((row) => row[c].trim() !== "").length >= relevant.length * 0.6);
      if (!varCols.length) varCols = [-1];
    }
    const tries = [];
    for (const order of orders) for (const varCol of varCols) {
      const data = build(order, varCol), r = solve(signals, data.groups, { tol, rel, first, last, pairs: opts.pairs });
      const shape = r.chosen.map((name, i) => (name === null ? "" : line(signals[i].steps, data.groups.get(name), r.off, tol, rel).links.map((l) => (l ? l.ev.row : "")).join(","))).join("|");
      tries.push({ order, varCol, data, r, shape });
    }
    const rank = (t) => t.r.total * 1e6 + (t.varCol >= 0 ? facts[t.varCol].filled : 0) - t.varCol / 1e3;
    tries.sort((x, y) => rank(y) - rank(x));
    const win = tries[0], rival = tries.find((t) => t !== win && t.shape !== win.shape && t.r.total >= win.r.total - Math.max(1, win.r.total * 0.1) && win.r.total > 0);
    if (!opts.roles && win.varCol >= 0) roles[win.varCol] = "variable";
    if (!opts.roles && refCol >= 0 && refCol !== win.varCol) roles[refCol] = "ident";
    const { groups, all } = win.data, sol = win.r, off = sol.off;

    // ---- what the tool is sure of, in words
    const notes = []; let sure = true;
    const columnName = (c) => "column " + (c + 1);
    evidence.push(`Time: ${columnName(timeCol)}.`);
    if (main >= 0) evidence.push(`${col("text") >= 0 ? "Text" : "Value"}: ${columnName(main)}, ${facts[main].found.size} of ${total} test values found in this column.`);
    else { sure = false; notes.push("No column holds the values of the test record. Choose the text or value column yourself."); }
    const lined = sol.chosen.reduce((n, name, i) => n + (name === null ? 0 : line(signals[i].steps, groups.get(name), off, tol, rel).links.filter((l) => l && l.byValue).length), 0);
    if (col("variable") >= 0) evidence.push(`Variable: ${columnName(col("variable"))}, ${lined} of ${total} test steps line up when the events are grouped by this column.`);
    else notes.push("No column names the HMI variable. All events are treated as one list.");
    if (col("field") >= 0) {
      evidence.push(`A second time column was found: ${columnName(col("field"))}. It is shown as the field time.`);
      if (!opts.roles) { sure = false; notes.push(`Two time columns were found. The tool took ${columnName(timeCol)} as the HMI time and ${columnName(col("field"))} as the field time. Check that this is right.`); }
    }
    if (col("ident") >= 0) evidence.push(`Identification: ${columnName(col("ident"))} holds IEC 61850 references of the test record.`);
    if (rival) { sure = false; notes.push(rival.order !== win.order ? "The dates can be read with the day first or the month first, and both readings fit the test record. Choose the right one." : `Another column (${columnName(rival.varCol)}) fits almost as well as the variable column. Check the choice.`); }
    // the two offsets are compared by how many steps they explain, not by the weighted totals, so a second copy of the
    // test with a little more time jitter still counts as "almost as good" on a large test
    const linksAt = (r) => r.chosen.reduce((n, name, i) => n + (name === null ? 0 : line(signals[i].steps, groups.get(name), r.off, tol, rel).links.filter((l) => l && l.byValue).length), 0);
    if (sol.second && sol.total > 0 && linksAt(sol.second) >= linksAt(sol) - 1) { sure = false; notes.push(`A second clock offset fits almost as well (${seconds(sol.second.off)} against ${seconds(off)}). The same test may be in the event list more than once.`); }
    if (sol.total < 3) { sure = false; notes.push("Very few test steps were found in the HMI event list. The reading of the file rests on weak evidence."); }

    // ---- the result for every signal and step
    const res = all.some((e) => e.t % 1000) || facts[timeCol].frac ? 1 : 1000;
    const margin = Math.max(5000, tol), inWindow = (e) => e.t - off >= first - margin && e.t - off <= last + margin;
    const out = [], count = { steps: total, found: 0, differs: 0, wrong: 0, missing: 0, failed: 0, unexpected: 0, outside: 0 };
    const diffs = [], taken = new Set();
    signals.forEach((sig, i) => {
      const name = sol.chosen[i], evs = name === null ? [] : groups.get(name);
      const lined = line(sig.steps, evs, off, tol, rel);
      const others = sol.live.map((n, j) => [n, sol.gain[i][j] >= 1e6 ? 0 : sol.gain[i][j]]).filter(([n, g]) => n !== name && g > 0).sort((a, b) => b[1] - a[1]);
      const score = lined.links.filter((l) => l && l.byValue).length, runner = others.length ? { variable: others[0][0], score: Math.floor(others[0][1]) } : null;
      const byIdent = !!(name !== null && sig.ident && evs.ident.has(sig.ident)), forced = !!(opts.pairs && opts.pairs[sig.key] !== undefined);
      const unsure = !forced && !byIdent && name !== null && !!runner && others[0][1] > 0 && lined.score - others[0][1] < Math.max(1.5, 0.2 * lined.score);
      const rows = sig.steps.map((st, k) => {
        const l = lined.links[k], row = { step: st, n: k + 1, ev: l ? l.ev : null, verdict: "missing", note: "" };
        if (l) {
          row.delta = l.ev.t - st.time - off; taken.add(l.ev.row);
          if (!l.byValue) { row.verdict = "wrong"; row.note = `The HMI shows "${l.ev.text.trim() || l.ev.value}" at this time.`; }
          else if (st.num !== null && innerNumber(l.ev.text.trim() ? l.ev.text : l.ev.value) !== null && stateWord(l.ev.text.trim() ? l.ev.text : l.ev.value)) {
            const shown = (l.ev.text.trim() ? l.ev.text : l.ev.value).trim();
            row.verdict = "differs"; row.word = stateWord(shown); row.note = `The HMI writes the value as "${shown}".`; diffs.push(l.ev.t - st.time); }
          else if ((l.ev.norm === st.norm || sameState(l.ev.norm, st.norm)) && l.ev.text !== st.value) { row.verdict = "differs"; row.note = `The HMI text ${textDifference(l.ev.text, st.value)}.`; diffs.push(l.ev.t - st.time); }
          else { row.verdict = "found"; diffs.push(l.ev.t - st.time); }
        }
        count[row.verdict]++; if (row.verdict === "differs") count.found++; if (st.failed) count.failed++;
        return row;
      });
      const unexpected = evs.filter((e) => inWindow(e) && !lined.used.has(evs.indexOf(e))), outside = evs.filter((e) => !inWindow(e)).length;
      count.unexpected += unexpected.length; count.outside += outside;
      out.push({ key: sig.key, short: sig.short, label: sig.label, ref: sig.ref, ied: sig.ied, iedText: sig.iedText, variable: name, score, of: sig.steps.length, runner, unsure, weak: name !== null && score < 2 && !byIdent && !forced, byIdent, forced, rows, unexpected, outside });
    });
    diffs.sort((a, b) => a - b);
    const result = { roles, facts, order: win.order, orders: facts[timeCol].orders, evidence, notes, sure, tol: tol / 1000, rel, res, offset: { ms: off, min: diffs.length ? diffs[0] : off, max: diffs.length ? diffs[diffs.length - 1] : off, n: diffs.length },
      window: { first, last }, signals: out, count, variables: sol.live.slice().sort(), events: { total: table.rows.length, read: all.length, inWindow: all.filter(inWindow).length }, hasField: col("field") >= 0, warnings: record.warnings.slice() };
    result.findings = findings(result);
    return result;
  }
  // A time span in words: seconds with one decimal, or hours, minutes and seconds when it is long.
  function seconds(ms) {
    const a = Math.round(Math.abs(ms) / 1000), sign = ms < 0 ? "minus " : "";
    if (a < 120) return (ms / 1000).toFixed(1) + " s";
    return sign + (a >= 3600 ? Math.floor(a / 3600) + " h " : "") + Math.floor((a % 3600) / 60) + " min " + (a % 60) + " s";
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
  const listed = (names) => { const u = [...new Set(names)]; return plural(u.length, "signal") + ": " + (u.length > 8 ? u.slice(0, 8).join(", ") + " and more" : u.join(", ")); };

  // The findings in plain words. kind: bad, warn, info or good.
  function findings(r) {
    const f = [], rows = r.signals.flatMap((s) => s.rows.map((row) => ({ ...row, sig: s })));
    const unpaired = r.signals.filter((s) => s.variable === null);
    if (unpaired.length) f.push({ kind: "bad", title: `${plural(unpaired.length, "signal")} did not appear in the HMI event list at all.`, detail: listed(unpaired.map((s) => s.short)) + ". No HMI variable shows these values at these times." });
    const paired = rows.filter((x) => x.sig.variable !== null);
    const byValue = new Map(); for (const x of paired) { if (!byValue.has(x.step.value)) byValue.set(x.step.value, []); byValue.get(x.step.value).push(x); }
    let loose = [];
    for (const [value, list] of byValue) {
      const miss = list.filter((x) => x.verdict === "missing");
      if (miss.length && miss.length === list.length && list.length > 1) f.push({ kind: "bad", title: `Value "${value}" never appeared in the HMI.`, detail: listed(miss.map((x) => x.sig.short)) + ". The test set sent the value. The HMI event list has no entry for it. If your HMI leaves this value out on purpose, this is expected." });
      else loose = loose.concat(miss);
    }
    if (loose.length) f.push({ kind: "bad", title: `${plural(loose.length, "test step")} did not appear in the HMI.`, detail: listed(loose.map((x) => x.sig.short)) + ". See the tables below for the steps." });
    // the same other text for the same value, again and again, is most likely the HMI's own name for that state
    const wrong = paired.filter((x) => x.verdict === "wrong"), byPair = new Map();
    for (const x of wrong) { const k = x.step.value + "\u0000" + (x.ev.text.trim() || x.ev.value); if (!byPair.has(k)) byPair.set(k, []); byPair.get(k).push(x); }
    let other = [];
    // a text that is another value the test set sends for the same signal is a swap (wiring or mapping), never a name
    // the values sent for a signal, with the state words that stand for them (OFF for False)
    const sentBy = (sig) => { const out = new Set(); for (const y of sig.rows) { out.add(y.step.norm); for (const w of BOOLEAN[y.step.norm] || []) out.add(w); } return out; };
    for (const list of byPair.values()) {
      const shown = list[0].ev.text.trim() || list[0].ev.value, swapped = list.filter((x) => sentBy(x.sig).has(norm(x.ev.text.trim() || x.ev.value))), named = list.filter((x) => !swapped.includes(x));
      if (swapped.length) f.push({ kind: "bad", title: `Value "${list[0].step.value}" appeared in the HMI as "${shown}", another value of the same signal.`, detail: listed(swapped.map((x) => x.sig.short)) + `. ${plural(swapped.length, "test step")}. The test set also sends "${shown}" for this signal, so this is not the HMI's name for the state: check the mapping or the wiring of the signal.` });
      if (named.length > 1) f.push({ kind: "bad", title: `Value "${list[0].step.value}" appeared in the HMI as "${shown}".`, detail: listed(named.map((x) => x.sig.short)) + `. ${plural(named.length, "test step")}: an event came at the right time with this text each time. If this is the HMI's own name for the state, it is expected; otherwise the HMI shows the wrong state.` });
      else other = other.concat(named);
    }
    if (other.length) f.push({ kind: "bad", title: `${plural(other.length, "test step")} appeared in the HMI with another text.`, detail: listed(other.map((x) => x.sig.short)) + ". An event came at the right time, and its text is not the value that was sent." });
    // measured values written with a state word: one finding that names each word, so a word such as INVALID stands out
    const worded = paired.filter((y) => y.verdict === "differs" && y.word), words = new Map();
    for (const x of worded) { if (!words.has(x.word)) words.set(x.word, []); words.get(x.word).push(x); }
    if (worded.length) f.push({ kind: "warn", title: `The HMI writes ${plural(worded.length, "measured value")} with a state word: ${[...words].map(([w, l]) => `${w} (${l.length})`).join(", ")}.`,
      detail: listed(worded.map((x) => x.sig.short)) + `. For example "${(worded[0].ev.text.trim() || worded[0].ev.value).trim()}". The number is the one that was sent. Check that each state word is the one you expect for that value.` });
    const byText = new Map(); for (const x of paired.filter((y) => y.verdict === "differs" && !y.word)) { const k = x.ev.text + "\u0000" + x.step.value; if (!byText.has(k)) byText.set(k, []); byText.get(k).push(x); }
    for (const list of byText.values()) f.push({ kind: "warn", title: `HMI text "${list[0].ev.text}" ${textDifference(list[0].ev.text, list[0].step.value)}.`, raw: list[0].ev.text, detail: listed(list.map((x) => x.sig.short)) + `. The test set sent "${list[0].step.value}". The value arrived, and the text in the HMI is not identical.` });
    const failed = rows.filter((x) => x.step.failed);
    if (failed.length) f.push({ kind: "warn", title: `${plural(failed.length, "test step")} did not pass in the test set itself.`, detail: listed(failed.map((x) => x.sig.short)) + ". Check these steps in the test record first." });
    const unsure = r.signals.filter((s) => s.unsure || s.weak);
    if (unsure.length) f.push({ kind: "warn", title: `The HMI variable of ${plural(unsure.length, "signal")} is not certain.`, detail: listed(unsure.map((s) => s.short)) + ". Another variable fits almost as well, or only one step was found. Check the pairing in the tables below." });
    if (r.offset.n) {
      const o = r.offset.ms, later = o >= 0;
      f.push({ kind: "info", title: `HMI event times are about ${seconds(Math.abs(o))} ${later ? "later" : "earlier"} than the test set times.`,
        detail: `Worked out from the data, spread ${(r.offset.min / 1000).toFixed(1)} to ${(r.offset.max / 1000).toFixed(1)} s. The cause is the difference between the HMI clock and the test set clock${Math.abs(o) >= 1800e3 ? ", which includes the time zone of the HMI," : ""} plus the delay of the HMI. The tool removes this offset before it compares times.` + (r.res >= 1000 ? " The HMI list has a resolution of 1 s." : "") });
    }
    if (r.count.unexpected) f.push({ kind: "info", title: `${plural(r.count.unexpected, "HMI event")} on the tested signals during the test did not come from a test step.`, detail: "They are listed under each signal." });
    else if (paired.length) f.push({ kind: "good", title: "No unexpected HMI events for the tested signals during the test.", detail: r.count.outside ? `${plural(r.count.outside, "event")} on the tested signals ${r.count.outside === 1 ? "lies" : "lie"} outside the test window. They are not counted.` : "" });
    return f;
  }
  // The time difference of one step in words, after the offset is removed.
  function deltaText(row, r) {
    if (row.delta === undefined) return "";
    if (r.res >= 1000 && Math.abs(row.delta) <= 1000) return "";      // nothing to say: inside the resolution of the HMI list
    return (row.delta >= 0 ? "+" : "−") + (Math.abs(row.delta) / 1000).toFixed(r.res >= 1000 ? 1 : 3) + " s";
  }
  const VERDICT = { found: "Found", differs: "Found, text differs", wrong: "Other text in HMI", missing: "Missing in HMI" };

  // ------------------------------------------------------------ the report as a table (for CSV and Excel)
  function reportTable(r) {
    const head = ["Signal", "IEC 61850 reference", "IED", "HMI variable", "Step", "Test set time (UTC)", "Value sent", "Expected value", "Test set result", "HMI time (HMI clock)"]
      .concat(r.hasField ? ["Field time in HMI"] : [], ["HMI text", "HMI value", "Time difference after offset (s)", "Result", "Note"]);
    const body = r.signals.flatMap((s) => s.rows.map((x) => [s.label, s.ref, s.ied, s.variable === null ? "" : s.variable, x.n, day(x.step.time) + " " + clock(x.step.time, true), x.step.value, x.step.expected, x.step.result,
      x.ev ? day(x.ev.t) + " " + clock(x.ev.t, r.res < 1000) : ""].concat(r.hasField ? [x.ev && !isNaN(x.ev.field) ? day(x.ev.field) + " " + clock(x.ev.field, true) : ""] : [],
      [x.ev ? x.ev.text : "", x.ev ? x.ev.value : "", x.delta === undefined ? "" : +(x.delta / 1000).toFixed(3), VERDICT[x.verdict], x.note])));
    return [head].concat(body);
  }
  function summaryTable(r, info) {
    const rows = [["Signal verification report"], [], ["Station or project", info.station || ""], ["Tested by", info.tester || ""], ["Note", info.note || ""], ["Test record", info.testName], ["HMI event list", info.hmiName], ["Test window, test set time (UTC)", `${day(r.window.first)} ${clock(r.window.first)} to ${clock(r.window.last)}`],
      ["Clock offset, HMI against test set (s)", +(r.offset.ms / 1000).toFixed(1)], ["How the HMI file was read", info.reading], [],
      ["Test steps", r.count.steps], ["Found in the HMI", r.count.found], ["Found with a different text", r.count.differs], ["Other text in the HMI", r.count.wrong], ["Missing in the HMI", r.count.missing], [], ["Findings"]];
    for (const f of r.findings) rows.push([f.title, f.detail]);
    return rows;
  }
  function csv(rows) {
    const cell = (v) => { const s = typeof v === "string" && /^[=+\-@\t]/.test(v) ? "'" + v : String(v == null ? "" : v); return /[",\r\n]/.test(s) || s !== s.trim() ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  }

  // ------------------------------------------------------------ Excel files (a zip of XML files)
  const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  // Opens a zip file. Returns a Map from file name to bytes.
  async function unzip(bytes) {
    let end = bytes.length - 22;
    while (end >= 0 && u32(bytes, end) !== 0x06054b50) end--;
    if (end < 0) throw new Error("not a zip file");
    const files = new Map(); let at = u32(bytes, end + 16);
    for (let n = u16(bytes, end + 10); n > 0; n--) {
      const method = u16(bytes, at + 10), size = u32(bytes, at + 20), nameLen = u16(bytes, at + 28), skip = u16(bytes, at + 30) + u16(bytes, at + 32), local = u32(bytes, at + 42);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
      const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28), data = bytes.subarray(start, start + size);
      files.set(name, method === 0 ? data : await inflate(data));
      at += 46 + nameLen + skip;
    }
    return files;
  }
  const kids = (node, tag) => Array.from(node.getElementsByTagName(tag));
  // Reads the first sheet of an .xlsx file as rows of text cells.
  async function xlsxRows(bytes) {
    const files = await unzip(bytes), xml = (name) => new DOMParser().parseFromString(new TextDecoder().decode(files.get(name)), "application/xml");
    const strings = files.has("xl/sharedStrings.xml") ? kids(xml("xl/sharedStrings.xml"), "si").map((si) => kids(si, "t").filter((t) => t.parentNode.nodeName !== "rPh").map((t) => t.textContent).join("")) : [];
    let sheet = "xl/worksheets/sheet1.xml";
    if (files.has("xl/workbook.xml") && files.has("xl/_rels/workbook.xml.rels")) {
      const firstSheet = kids(xml("xl/workbook.xml"), "sheet")[0], id = firstSheet && (firstSheet.getAttribute("r:id") || firstSheet.getAttribute("id"));
      const relation = kids(xml("xl/_rels/workbook.xml.rels"), "Relationship").find((x) => x.getAttribute("Id") === id);
      if (relation) sheet = relation.getAttribute("Target").replace(/^\/?(xl\/)?/, "xl/");
    }
    if (!files.has(sheet)) sheet = [...files.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0];
    if (!sheet) throw new Error("no sheet in the file");
    const rows = [];
    for (const row of kids(xml(sheet), "row")) {
      const r = +row.getAttribute("r") - 1 || rows.length, cells = [];
      for (const c of kids(row, "c")) {
        const letters = /^[A-Z]+/.exec(c.getAttribute("r") || ""); let at = cells.length;
        if (letters) { at = 0; for (const ch of letters[0]) at = at * 26 + ch.charCodeAt(0) - 64; at--; }
        const type = c.getAttribute("t"), v = kids(c, "v")[0];
        const text = type === "inlineStr" ? kids(c, "t").map((t) => t.textContent).join("") : !v ? "" : type === "s" ? strings[+v.textContent] || "" : v.textContent;
        while (cells.length < at) cells.push(""); cells[at] = text;
      }
      while (rows.length < r) rows.push([]); rows[r] = cells;
    }
    return rows;
  }
  // Reads the first sheet of an old Excel file (.xls, the format some HMIs export) as rows of text cells.
  // The file is a compound file holding a "Workbook" stream of BIFF8 records; only the records that hold cell
  // values are read: shared strings, text, numbers. A number is written as it is stored, with no number format.
  function xlsRows(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), u16 = (o) => dv.getUint16(o, true), u32 = (o) => dv.getUint32(o, true);
    if (bytes.length < 512 || u32(0) !== 0xE011CFD0 || u32(4) !== 0xE11AB1A1) throw new Error("not an .xls file");
    // Every count and pointer in the file is checked against the file size, so a damaged or crafted file ends with
    // an error, never with an endless loop or a huge allocation.
    const shift = u16(0x1E), mshift = u16(0x20);
    if ((shift !== 9 && shift !== 12) || mshift !== 6) throw new Error("not an .xls file");
    const sec = 1 << shift, mini = 1 << mshift, cutoff = u32(0x38), END = 0xFFFFFFFE, sectors = Math.floor(bytes.length / sec);
    const at = (n) => { if (n >= sectors - 1) throw new Error("the .xls file is damaged"); return (n + 1) * sec; };
    // the sector table: from the 109 entries in the header, then from the chained extra sectors
    const fatSecs = [];
    for (let i = 0; i < 109; i++) { const v = u32(0x4C + i * 4); if (v < END) fatSecs.push(v); }
    const seenDifat = new Set();
    for (let d = u32(0x44), n = Math.min(u32(0x48), sectors); n > 0 && d < END && !seenDifat.has(d); n--) {
      seenDifat.add(d); for (let i = 0; i < sec / 4 - 1; i++) { const v = u32(at(d) + i * 4); if (v < END) fatSecs.push(v); } d = u32(at(d) + sec - 4);
    }
    if (fatSecs.length > sectors) throw new Error("the .xls file is damaged");
    const fat = []; for (const f of fatSecs) for (let i = 0; i < sec / 4; i++) fat.push(u32(at(f) + i * 4));
    // a chain of sectors; a loop or a pointer past the table ends it with an error
    const chain = (start, table) => { const out = [], seen = new Set(); for (let s = start; s < END; s = table[s]) { if (s >= table.length || seen.has(s)) throw new Error("the .xls file is damaged"); seen.add(s); out.push(s); } return out; };
    const read = (start, len) => { const list = chain(start, fat); len = Math.min(len, list.length * sec); const out = new Uint8Array(len); let o = 0; for (const s of list) { const n = Math.min(sec, len - o); if (n <= 0) break; out.set(bytes.subarray(at(s), at(s) + n), o); o += n; } return out; };
    // the directory: find the workbook stream
    const dirBytes = read(u32(0x30), Infinity), dd = new DataView(dirBytes.buffer);
    const entries = [];
    for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
      const nl = dd.getUint16(o + 64, true); if (!nl) continue;
      entries.push({ name: new TextDecoder("utf-16le").decode(dirBytes.subarray(o, o + nl - 2)), type: dirBytes[o + 66], start: dd.getUint32(o + 116, true), size: dd.getUint32(o + 120, true) });
    }
    const wb = entries.find((e) => e.type === 2 && /^(workbook|book)$/i.test(e.name)), root = entries.find((e) => e.type === 5);
    if (!wb || !root) throw new Error("no workbook in the .xls file");
    let data;
    if (wb.size >= cutoff) data = read(wb.start, wb.size);
    else {
      const ministream = read(root.start, root.size), mfat = [];
      const mf = read(u32(0x3C), Infinity), md = new DataView(mf.buffer); for (let i = 0; i < mf.length / 4; i++) mfat.push(md.getUint32(i * 4, true));
      const list = chain(wb.start, mfat), size = Math.min(wb.size, list.length * mini);
      data = new Uint8Array(size); let o = 0;
      for (const s of list) { const n = Math.min(mini, size - o); if (n <= 0) break; if ((s + 1) * mini > ministream.length) throw new Error("the .xls file is damaged"); data.set(ministream.subarray(s * mini, s * mini + n), o); o += n; }
    }
    // the records: shared strings in the workbook part, then the cells of the first sheet
    const rd = new DataView(data.buffer, data.byteOffset, data.byteLength), recs = [];
    for (let o = 0; o + 4 <= data.length;) { const type = rd.getUint16(o, true), len = rd.getUint16(o + 2, true); recs.push({ type, o: o + 4, len }); o += 4 + len; }
    const cp1252 = new TextDecoder("windows-1252"), u16le = new TextDecoder("utf-16le");
    // a BIFF8 text: char count, flags, optional run and extension counts, then the characters, which may go on in CONTINUE records
    function strings(parts, count) {
      const out = []; let pi = 0, o = parts[0].o, endOf = parts[0].o + parts[0].len;
      const next = () => { pi++; if (pi >= parts.length) throw new Error("the shared strings of the .xls file end too early"); o = parts[pi].o; endOf = o + parts[pi].len; };
      const need = () => { if (o >= endOf) next(); };
      for (let k = 0; k < count; k++) {
        need(); const n = rd.getUint16(o, true); o += 2; need(); let flags = data[o++];
        let runs = 0, ext = 0;
        if (flags & 8) { runs = rd.getUint16(o, true); o += 2; }
        if (flags & 4) { ext = rd.getInt32(o, true); o += 4; }
        let text = "", left = n;
        while (left > 0) {
          if (o >= endOf) { next(); flags = data[o++]; }      // a string that goes on: the next part has its own flags byte
          const wide = flags & 1, fit = Math.min(left, Math.floor((endOf - o) / (wide ? 2 : 1)));
          if (fit <= 0) throw new Error("the shared strings of the .xls file are damaged");
          text += (wide ? u16le : cp1252).decode(data.subarray(o, o + fit * (wide ? 2 : 1))); o += fit * (wide ? 2 : 1); left -= fit;
        }
        let skip = runs * 4 + ext; while (skip > 0) { if (o >= endOf) next(); const s = Math.min(skip, endOf - o); o += s; skip -= s; }
        out.push(text);
      }
      return out;
    }
    const label = (o) => { const n = rd.getUint16(o, true), wide = data[o + 2] & 1; return (wide ? u16le : cp1252).decode(data.subarray(o + 3, o + 3 + n * (wide ? 2 : 1))); };
    const rk = (v) => { let x; if (v & 2) x = v >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xFFFFFFFC, true); x = b.getFloat64(0, true); } return v & 1 ? x / 100 : x; };
    const num = (x) => String(Math.round(x * 1e9) / 1e9);
    let sst = [], sheets = 0; const rows = [];
    const put = (r, c, v) => { while (rows.length <= r) rows.push([]); const row = rows[r]; while (row.length < c) row.push(""); row[c] = v; };
    for (let i = 0; i < recs.length; i++) {
      const { type, o } = recs[i];
      if (type === 0x0809) {                                        // BOF: 1 is the workbook part, 2 the first sheet
        if (rd.getUint16(o, true) !== 0x0600) throw new Error("this .xls file is from Excel 95 or older. Save it in Excel as .xls (Excel 97-2003), .csv or .txt");
        sheets++; continue;
      }
      if (type === 0x000A && sheets >= 2) break;                    // EOF of the first sheet
      if (type === 0x00FC) { const parts = [recs[i]]; for (let j = i + 1; j < recs.length && recs[j].type === 0x003C; j++) parts.push(recs[j]); sst = strings(parts.map((p, k) => (k ? p : { o: p.o + 8, len: p.len - 8 })), rd.getUint32(o + 4, true)); continue; }
      if (sheets < 2) continue;
      if (type === 0x00FD) put(rd.getUint16(o, true), rd.getUint16(o + 2, true), sst[rd.getUint32(o + 6, true)] || "");
      else if (type === 0x0204) put(rd.getUint16(o, true), rd.getUint16(o + 2, true), label(o + 6));
      else if (type === 0x0203) put(rd.getUint16(o, true), rd.getUint16(o + 2, true), num(rd.getFloat64(o + 6, true)));
      else if (type === 0x027E) put(rd.getUint16(o, true), rd.getUint16(o + 2, true), num(rk(rd.getInt32(o + 6, true))));
      else if (type === 0x0006) {                                   // FORMULA: the result it holds; a text result comes in the STRING record after it
        const r = rd.getUint16(o, true), c = rd.getUint16(o + 2, true);
        if (rd.getUint16(o + 12, true) !== 0xFFFF) put(r, c, num(rd.getFloat64(o + 6, true)));
        else if (data[o + 6] === 0 && recs[i + 1] && recs[i + 1].type === 0x0207) put(r, c, label(recs[i + 1].o));
        else if (data[o + 6] === 1) put(r, c, data[o + 8] ? "TRUE" : "FALSE");
      }
      else if (type === 0x0205 && data[o + 7] === 0) put(rd.getUint16(o, true), rd.getUint16(o + 2, true), data[o + 6] ? "TRUE" : "FALSE");   // BOOLERR, a boolean
      else if (type === 0x00BD) { const r = rd.getUint16(o, true), first = rd.getUint16(o + 2, true), n = (recs[i].len - 6) / 6; for (let k = 0; k < n; k++) put(r, first + k, num(rk(rd.getInt32(o + 4 + k * 6 + 2, true)))); }
    }
    return rows;
  }
  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // Packs files into a zip without compression. files: [[name, text]].
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let at = 0;
    const head = (sig, extra, name, data, crc) => { const b = new Uint8Array(extra + name.length), v = new DataView(b.buffer); v.setUint32(0, sig, true); return { b, v }; };
    for (const [fileName, text] of files) {
      const name = enc.encode(fileName), data = enc.encode(text), crc = crc32(data);
      const l = head(0x04034b50, 30, name); l.v.setUint16(4, 20, true); l.v.setUint16(6, 0x800, true); l.v.setUint32(14, crc, true); l.v.setUint32(18, data.length, true); l.v.setUint32(22, data.length, true); l.v.setUint16(26, name.length, true); l.b.set(name, 30);
      const c = head(0x02014b50, 46, name); c.v.setUint16(4, 20, true); c.v.setUint16(6, 20, true); c.v.setUint16(8, 0x800, true); c.v.setUint32(16, crc, true); c.v.setUint32(20, data.length, true); c.v.setUint32(24, data.length, true); c.v.setUint16(28, name.length, true); c.v.setUint32(42, at, true); c.b.set(name, 46);
      parts.push(l.b, data); central.push(c.b); at += l.b.length + data.length;
    }
    const size = central.reduce((n, b) => n + b.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
    const out = new Uint8Array(at + size + 22); let o = 0;
    for (const b of parts.concat(central, [end])) { out.set(b, o); o += b.length; }
    return out;
  }
  const xmlEsc = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  // Writes an .xlsx file. sheets: [[name, rows]]. Cells are text or numbers.
  function xlsxFile(sheets) {
    const letters = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
    const sheetXml = (rows) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rows.map((row, r) => `<row r="${r + 1}">` + row.map((v, c) => (v === "" || v == null ? "" : typeof v === "number" ? `<c r="${letters(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${letters(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`)).join("") + "</row>").join("") + "</sheetData></worksheet>";
    const P = "http://schemas.openxmlformats.org/package/2006/", O = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([
      ["[Content_Types].xml", `${X}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>"],
      ["_rels/.rels", `${X}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${O}"><sheets>` + sheets.map(([name], i) => `<sheet name="${xmlEsc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
      ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${P}relationships">` + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") + "</Relationships>"],
    ].concat(sheets.map(([, rows], i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(rows)])));
  }

  // ------------------------------------------------------------ a report copied as HTML
  const BLOCKS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "caption", "pre", "span", "b", "strong"]);
  // Turns the HTML that a tool puts on the clipboard into rows: every table row is a row, every other line of text is a row with one cell.
  function htmlRows(html) {
    const doc = new DOMParser().parseFromString(html, "text/html"), rows = [];
    const text = (n) => (n.textContent || "").replace(/\s+/g, " ").trim(), tag = (n) => (n.nodeName || "").toLowerCase();
    const walk = (node) => {
      for (const child of Array.from(node.childNodes || [])) {
        const t = tag(child);
        if (t === "tr") rows.push(Array.from(child.childNodes).filter((c) => tag(c) === "td" || tag(c) === "th").map(text));
        else if (t === "style" || t === "script" || t === "head" || t === "title") continue;
        else if (child.nodeType === 3) { if (text(child)) rows.push([text(child)]); }
        else if (BLOCKS.has(t) && !Array.from(child.getElementsByTagName("*")).some((d) => ["table", "tr", "p", "div", "li", "br"].includes(tag(d))) && tag(child) !== "br") { if (text(child)) rows.push([text(child)]); }
        else walk(child);
      }
    };
    walk(doc.body || doc.documentElement || doc);
    return rows;
  }
  const textRows = (text) => text.split(/\r\n|\n|\r/).map((l) => l.split("\t"));

  return { SOURCES, register, ROLES, VERDICT, decode, delimited, stamp, millis, clock, day, norm, number, innerNumber, readTestRows, compare, findings, deltaText, seconds,
    reportTable, summaryTable, csv, unzip, xlsxRows, xlsRows, xlsxFile, htmlRows, textRows, textDifference };
})();
if (typeof module !== "undefined") module.exports = Verify;
