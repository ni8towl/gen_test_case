// Checks the OpenSCD plugin in a real browser (headless Chrome), inside the small host of tests/host.
// The host follows the plugin contract: it imports the plugin file, defines the default export under its own
// tag, sets doc and docVersion, changes docVersion, and swaps the content of the document under the same object.
// The main check: the file made in the plugin is the same, byte for byte, as the file the website makes for
// the same example inputs. The website here is the site that web/build.py collects from this repository.
//
// Run from the repository root:
//   npm install --no-save puppeteer-core
//   node tests/plugin_host.js            (Chrome is found by itself; or set CHROME to the program file)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), { execFileSync } = require("child_process");
const puppeteer = require("puppeteer-core");
const ROOT = path.dirname(__dirname);
const CHROME = process.env.CHROME || ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".xml": "text/xml", ".scd": "text/xml" };
let ok = true;
const check = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(58), extra, good ? "ok" : "WRONG"); };
const COMMAND = "AA1D1Q01Q1QB1/CSWI1.Pos", LOGIC = path.join(ROOT, "examples", "interlocking_FBD_61131-3.xml");

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-host-")), site = path.join(work, "site"), downloads = path.join(work, "downloads");
  fs.mkdirSync(downloads);
  execFileSync(process.env.PYTHON || "python3", [path.join(ROOT, "web", "build.py"), site, "--version", "hosttest"], { stdio: "ignore" });
  // the site, the test host at /host/ and the made-up files at /fixtures/
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    if (url === "/favicon.ico") { res.writeHead(204); return res.end(); }
    const file = url.startsWith("/host/") ? path.join(ROOT, "tests", "host", url.slice(6) || "index.html")
      : url.startsWith("/fixtures/") ? path.join(ROOT, "tests", "fixtures", url.slice(10)) : path.join(site, url === "/" ? "index.html" : url);
    if (!path.resolve(file).startsWith(ROOT) && !path.resolve(file).startsWith(work)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => { res.writeHead(err ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); res.end(err ? "" : data); });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--no-proxy-server"] });
  try {
    // every file a page hands to the browser as a download is also kept as text, to compare it
    const watch = async (page) => {
      page.errors = [];
      page.on("pageerror", (e) => page.errors.push(String(e)));
      page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
      await page.evaluateOnNewDocument(() => {
        window.madeFiles = [];
        const make = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => { blob.text().then((t) => window.madeFiles.push(t)); return make(blob); };
      });
      const client = await page.createCDPSession();
      await client.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    };
    const lastFile = async (page, count) => { await page.waitForFunction((n) => window.madeFiles.length >= n, {}, count); return page.evaluate(() => window.madeFiles[window.madeFiles.length - 1]); };
    // the file as Chrome wrote it to the downloads folder. Chrome first makes an empty file of that name, and on
    // some computers the content comes seconds later: wait for the content, for up to 30 seconds.
    const saved = async (name) => {
      for (const end = Date.now() + 30000; Date.now() < end;) { const p = path.join(downloads, name); if (fs.existsSync(p) && fs.statSync(p).size) { const t = fs.readFileSync(p, "utf8"); fs.unlinkSync(p); return t; } await new Promise((r) => setTimeout(r, 50)); }
      return null;
    };

    // ---------------------------------------------------------------- the website: the four files of the example
    const sitePage = await browser.newPage();
    await watch(sitePage);
    await sitePage.goto(base + "/index.html");
    await sitePage.waitForFunction(() => window.logicTestStarted);
    await sitePage.evaluate(() => document.getElementById("ex").click());
    await sitePage.waitForFunction(() => document.getElementById("m0").textContent.startsWith("Example loaded"));
    const siteFiles = {};
    let made = 0;
    for (const [type, t] of [["switchgear", 2], ["single point", 1]]) for (const [method, id] of [["every combination", "oAll"], ["smart reduction", "oSmart"]]) {
      await sitePage.evaluate((t, id) => { document.querySelector(`#seg button[data-t="${t}"]`).click(); document.getElementById(id).click(); document.getElementById("gen").click(); }, t, id);
      siteFiles[type + ", " + method] = await lastFile(sitePage, ++made);
      await saved("Interlocking_test.json");
    }
    check("website: four files made", Object.values(siteFiles).every((t) => t && t.includes('"testCases"')) && new Set(Object.values(siteFiles)).size === 4, sitePage.errors.join(" | "));

    // ---------------------------------------------------------------- the plugin in the test host
    const page = await browser.newPage();
    await watch(page);
    await page.goto(base + "/host/index.html?plugin=" + encodeURIComponent("../plugin/index.js?screen=compact"));
    await page.waitForFunction(() => window.hostReady);
    const el = (id) => page.evaluateHandle((id) => window.host.element.shadowRoot.getElementById(id), id);
    const text = (id) => page.evaluate((id) => window.host.element.shadowRoot.getElementById(id).textContent, id);
    const shadow = (fn, ...args) => page.evaluate(`(${fn})(window.host.element.shadowRoot, ...${JSON.stringify(args)})`);
    const settle = () => page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    const type = async (key, value) => { await shadow((root, key, value) => { const i = root.querySelector(`input[data-key="${key}"]`); i.value = value; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }, key, value); await settle(); };
    const click = async (selector) => { await shadow((root, selector) => root.querySelector(selector).click(), selector); await settle(); };

    check("host: defines the plugin under its own tag", await page.evaluate(() => window.host.defined.length === 1 && window.host.defined[0] === window.host.tag && window.host.element instanceof customElements.get(window.host.tag) && !!window.host.element.shadowRoot));
    check("no document: the screen says so", (await text("doc")).startsWith("No document is open."));
    await (await el("file")).uploadFile(LOGIC);
    await page.waitForFunction(() => window.host.element.shadowRoot.getElementById("fileSt").textContent.startsWith("✓"));
    check("no document: logic file read", (await text("formulaSt")).includes("6 inputs") && (await shadow((root) => root.getElementById("formula").value)) === "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)");
    check("no document: addresses of the file, form checked", await shadow((root) => Array.from(root.querySelectorAll("[data-res]")).slice(0, 7).every((r) => r.textContent === "✓ form correct") && Array.from(root.querySelectorAll("[data-src]")).slice(0, 7).every((r) => r.textContent === "logic file")));
    check("no document: pick is off", await shadow((root) => Array.from(root.querySelectorAll("[data-pick]")).every((b) => b.disabled)));
    await click("#gen");
    check("no document: no plan, with a message", (await text("msg")).startsWith("No document is open.") && await page.evaluate(() => window.madeFiles.length === 0));

    await page.evaluate(() => window.host.openAddress("../examples/20261217_NUCBX1.scd"));
    await page.waitForFunction(() => window.host.element.shadowRoot.getElementById("doc").textContent.includes("mapped logical nodes"));
    const docBefore = await page.evaluate(() => window.host.text());
    check("document open: read", /16 IEDs, \d+ mapped logical nodes/.test(await text("doc")), await text("doc"));
    // the short screen suggests the command of the switch whose interlocking gives Output1; an emptied command stays empty
    check("command, short screen: suggested from the open document", await shadow((root) => root.querySelector('input[data-key="cmd"]').value === "AA1D1Q01Q1QB1/CSWI1.Pos" && root.querySelector('[data-src="cmd"]').textContent === "suggested"),
      await shadow((root) => root.querySelector('input[data-key="cmd"]').value + " | " + root.querySelector('[data-src="cmd"]').textContent));
    await type("cmd", ""); await new Promise((r) => setTimeout(r, 500));
    check("command, short screen: a command emptied by the user stays empty", await shadow((root) => root.querySelector('input[data-key="cmd"]').value === "" && root.querySelector('[data-src="cmd"]').textContent === ""));
    await type("cmd", COMMAND);
    check("document open: every signal found", (await text("sum")).startsWith("All 8 signals are in the open document. Device under test: AA1D1Q01Q1")
      && await shadow((root) => Array.from(root.querySelectorAll("[data-res]")).every((r) => r.textContent === "✓ found")));
    check("document open: the command is manual", await shadow((root) => root.querySelector('[data-src="cmd"]').textContent === "manual"));

    let count = 0;
    for (const typeName of ["switchgear", "single point"]) for (const method of ["every combination", "smart reduction"]) {
      await click(`#type button[data-v="${typeName}"]`); await click(`#method button[data-v="${method}"]`); await click("#gen");
      const fromBlob = await lastFile(page, ++count), fromDisk = await saved("Interlocking_test.json"), want = siteFiles[typeName + ", " + method];
      check(`same file as the website: ${typeName}, ${method}`, fromBlob === want && Buffer.from(fromBlob).equals(Buffer.from(want)), `bytes=${Buffer.byteLength(fromBlob)}`);
      check(`download written by the browser: ${typeName}, ${method}`, fromDisk !== null && Buffer.from(fromDisk).equals(Buffer.from(want)));
    }
    check("plan: the screen shows it", (await text("outText")).includes("Interlocking_test.json") && (await text("msg")).startsWith("Test plan ready.")
      && await shadow((root) => root.getElementById("link").getAttribute("download") === "Interlocking_test.json" && root.getElementById("link").href.startsWith("blob:")));

    // ---------------------------------------------------------------- a typed formula and a picked address
    await click('#type button[data-v="switchgear"]'); await click('#method button[data-v="every combination"]');
    await shadow((root) => { const f = root.getElementById("formula"); f.value = "Input1 and not Input2"; f.dispatchEvent(new Event("input", { bubbles: true })); });
    await settle();
    check("typed formula: two inputs, addresses kept", (await text("formulaSt")).startsWith("2 inputs. Logic typed here.") && await shadow((root) => root.querySelectorAll("input[data-key]").length === 4 && root.querySelector('input[data-key="in1"]').value !== ""));
    await click('[data-pick="in0"]');
    check("pick: the lists come from the document", await shadow((root) => !root.getElementById("picker").hidden && root.getElementById("pn").options.length > 10 && root.getElementById("po").options.length > 0));
    await shadow((root) => { const f = root.getElementById("pf"); f.value = "Q05Q1CBSW/XSWI2"; f.dispatchEvent(new Event("input", { bubbles: true })); });
    const picked = await shadow((root) => { const pn = root.getElementById("pn"); pn.selectedIndex = 0; pn.dispatchEvent(new Event("change", { bubbles: true })); return [pn.value, root.getElementById("po").value, root.getElementById("pa").value]; });
    await click("#pu");
    check("pick: the address is set, its source is manual", picked.join() === "AA1D1Q05Q1CBSW/XSWI2,Pos,stVal" && await shadow((root) => root.querySelector('input[data-key="in0"]').value === "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal"
      && root.querySelector('[data-src="in0"]').textContent === "manual" && root.querySelector('[data-res="in0"]').textContent === "✓ found" && root.getElementById("picker").hidden), picked.join("."));
    await type("in1", "AA1D1Q05Q1CBSW/XSWI2.Poss.stVal");
    check("typed address: the problem is named", await shadow((root) => root.querySelector('[data-why="in1"]').textContent === "Data object Poss is not in logical node XSWI2." && !root.querySelector('[data-why="in1"]').hidden));
    await click("#gen");
    check("typed address: no plan while a problem stays", (await text("msg")) === "Correct the problems in the signal list first." && await page.evaluate((n) => window.madeFiles.length === n, count));
    await type("in1", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVal");
    await click("#gen");
    const typedFile = JSON.parse(await lastFile(page, ++count));
    await saved("Interlocking_test.json");
    check("typed formula: plan made", typedFile.testCases[0].testSteps.length === 5 && typedFile.testCases[0].signalGroups[0].signalRefs.join() === "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal,AA1D1Q05Q1CBSW/XSWI1.Pos.stVal");

    // ---------------------------------------------------------------- the picker follows the screen and the document
    const pickerOpen = () => shadow((root) => !root.getElementById("picker").hidden);
    await (await el("file")).uploadFile(LOGIC);
    await page.waitForFunction(() => window.host.element.shadowRoot.querySelectorAll("input[data-key]").length === 8);
    await click('[data-pick="in5"]');
    await shadow((root) => { const f = root.getElementById("formula"); f.value = "Input1 and Input2"; f.dispatchEvent(new Event("input", { bubbles: true })); });
    await settle();
    check("pick: closed when its signal leaves the screen", !(await pickerOpen()) && await shadow((root) => root.querySelectorAll("input[data-key]").length === 4 && Array.from(root.querySelectorAll("[data-pick]")).every((b) => b.textContent === "Pick")) && page.errors.length === 0, page.errors.join(" | "));
    await click('[data-pick="cmd"]'); await click('#type button[data-v="single point"]');
    check("pick: closed when the command is not used", !(await pickerOpen()));
    await click('#type button[data-v="switchgear"]'); await click('[data-pick="in0"]');
    await shadow((root) => root.getElementById("pf").focus());
    await page.evaluate(() => window.host.bump()); await settle();
    check("pick: keeps the focus when the document version changes", await pickerOpen() && await shadow((root) => root.activeElement === root.getElementById("pf")));
    // typing alone, with no change event: the check follows after a short wait
    await shadow((root) => { const i = root.querySelector('input[data-key="in1"]'); i.value = "AA1D1Q05Q1CBSW/XSWI9.Pos.stVal"; i.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForFunction(() => window.host.element.shadowRoot.querySelector('[data-res="in1"]').textContent === "✕ problem", { timeout: 3000 });
    check("typing: checked after a short wait, the picker stays", await pickerOpen() && await shadow((root) => root.querySelector('[data-why="in1"]').textContent === "Logical node XSWI9 is not in the SCD file."));
    await type("in1", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVal");
    const nodesBefore = await shadow((root) => root.getElementById("pn").options.length);
    const live = await page.evaluate(() => window.host.text());
    await page.evaluate(() => window.host.swapAddress("../fixtures/synthetic_unmapped_lnode.scd")); await settle();
    const nodesAfter = await shadow((root) => root.getElementById("pn").options.length);
    check("pick: lists read again when the content is swapped", await pickerOpen() && nodesBefore === 144 && nodesAfter === 2, `nodes ${nodesBefore} to ${nodesAfter}`);
    await page.evaluate((text) => window.host.swap(text), live); await settle();
    await click("#pc"); await click("#gen");
    await lastFile(page, ++count); await saved("Interlocking_test.json");
    // another document object under the same version: the finished plan must go
    await page.evaluate(async () => { const text = await (await fetch("../fixtures/synthetic_unmapped_lnode.scd")).text(); window.host.element.doc = new DOMParser().parseFromString(text, "application/xml"); });
    await settle();
    check("new document object, same version: the plan is withdrawn", await shadow((root) => root.getElementById("out").hidden) && (await text("msg")) === "The document changed. Generate the plan again.");
    await page.evaluate(() => { window.host.element.doc = window.host.doc; }); await settle();
    // a host that counts edits in editCount only
    await click("#gen"); await lastFile(page, ++count); await saved("Interlocking_test.json");
    await page.evaluate(() => { window.host.element.editCount = 7; }); await settle();
    check("editCount changed: the finished plan is withdrawn", await shadow((root) => root.getElementById("out").hidden));
    await click("#gen"); await lastFile(page, ++count); await saved("Interlocking_test.json");

    // ---------------------------------------------------------------- the document changes
    await page.evaluate(() => window.host.bump());
    await settle();
    check("docVersion changed: the finished plan is withdrawn", (await text("msg")) === "The document changed. Generate the plan again." && await shadow((root) => root.getElementById("out").hidden));
    check("the document was only read", (await page.evaluate(() => window.host.text())) === docBefore);
    await page.evaluate(() => window.host.swapAddress("../fixtures/synthetic_unmapped_lnode.scd"));
    await settle();
    const after = await text("doc");
    check("content swapped under the same object: read again", !after.includes("16 IEDs") && await shadow((root) => root.querySelector('[data-res="in0"]').textContent === "✕ problem"), after);
    await click("#gen");
    check("content swapped: no plan from the old content", (await text("msg")) === "Correct the problems in the signal list first.");
    await page.evaluate(() => window.host.close());
    await settle();
    check("document closed: the screen says so", (await text("doc")).startsWith("No document is open."));
    check("the plugin defined no element and raised no error", await page.evaluate(() => window.host.defined.length === 1) && page.errors.length === 0, page.errors.join(" | "));

    // ================================================================ the full screen: the website in a frame
    const full = await browser.newPage();
    await watch(full);
    await full.goto(base + "/host/index.html");
    await full.waitForFunction(() => window.hostReady && window.host.element.shadowRoot.querySelector("iframe"));
    const frame = await (await full.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
    await frame.waitForFunction(() => window.logicTestStarted && document.documentElement.dataset.embed === "1");
    const inFrame = (fn, ...args) => frame.evaluate(fn, ...args);
    const step = (k) => inFrame((k) => document.querySelector(`#nav .step[data-k="${k}"]`).click(), k);
    const pause = () => new Promise((r) => setTimeout(r, 500));      // the plugin waits a moment before it sends a changed document
    check("full screen: the website runs in a frame of the plugin", await full.evaluate(() => { const f = window.host.element.shadowRoot.querySelector("iframe"); return f.src.includes("index.html?embed=1") && f.getBoundingClientRect().height >= 560 && window.host.defined.length === 1; }));
    await step(1);
    check("full screen, no document: the page says so", (await inFrame(() => document.getElementById("hostText").textContent)).startsWith("No file is open in the editor.") && await inFrame(() => getComputedStyle(document.getElementById("hostUse")).display === "none" && document.getElementById("hostText").offsetParent !== null));
    await full.evaluate(() => window.host.openAddress("../examples/20261217_NUCBX1.scd"));
    await frame.waitForFunction(() => document.getElementById("scdName").textContent.includes("(open in the editor)"));
    const fullBefore = await full.evaluate(() => window.host.text());
    check("full screen: the open document is the SCD file of the page", (await inFrame(() => document.getElementById("hostText").textContent)).startsWith("This is the file open in the editor.")
      && (await inFrame(() => document.getElementById("chkText").textContent)).includes("signals"));
    await step(0);
    await (await frame.$("#plcFile")).uploadFile(LOGIC);
    await frame.waitForFunction(() => document.querySelectorAll('#draw [data-sig^="in"]').length === 6);
    await inFrame((address) => { const i = document.querySelector('#draw [data-sig="cmd"]'); i.value = address; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }, COMMAND);
    await step(1);
    check("full screen: every signal found in the open document", (await inFrame(() => document.getElementById("chkText").textContent)) === "All 8 signals are in the SCD file."
      && (await inFrame(() => document.getElementById("dut").textContent)).includes("AA1D1Q01Q1"));
    await step(2);
    let fullCount = 0;
    for (const [typeName, t] of [["switchgear", 2], ["single point", 1]]) for (const [method, id] of [["every combination", "oAll"], ["smart reduction", "oSmart"]]) {
      await inFrame((t, id) => { document.querySelector(`#seg button[data-t="${t}"]`).click(); document.getElementById(id).click(); document.getElementById("gen").click(); }, t, id);
      await frame.waitForFunction((n) => window.madeFiles.length >= n, {}, ++fullCount);
      const made = await inFrame(() => window.madeFiles[window.madeFiles.length - 1]), onDisk = await saved("Interlocking_test.json"), want = siteFiles[typeName + ", " + method];
      check(`full screen, same file as the website: ${typeName}, ${method}`, Buffer.from(made).equals(Buffer.from(want)) && onDisk !== null && Buffer.from(onDisk).equals(Buffer.from(want)));
    }
    await full.evaluate(() => { window.host.element.docName = "station.scd"; }); await pause();
    check("full screen, only the file name changed: the finished plan stays", await inFrame(() => !document.getElementById("res").hidden && document.getElementById("scdName").textContent === "station.scd (open in the editor)"));
    check("full screen: the gate editor and the step preview are there", await inFrame(() => document.querySelectorAll("#draw [data-id], #draw .gate, #draw g").length > 0 && !document.getElementById("res").hidden));
    // the document changes in the editor
    await full.evaluate(() => window.host.swapAddress("../fixtures/synthetic_unmapped_lnode.scd")); await pause();
    check("full screen, content swapped: the finished plan is withdrawn", await inFrame(() => document.getElementById("res").hidden && document.getElementById("m2").textContent === "The file in the editor changed. Generate the plan again."));
    await step(1);
    check("full screen, content swapped: the signals are checked again", (await inFrame(() => document.getElementById("chkText").textContent)).startsWith("0 of 7 signals are correct."), await inFrame(() => document.getElementById("chkText").textContent));
    await full.evaluate((text) => window.host.swap(text), fullBefore); await pause();
    check("full screen, content back: found again", (await inFrame(() => document.getElementById("chkText").textContent)).startsWith("All 7 signals"));
    // inside an editor the example brings its logic and signals only: the SCD file stays the one in the editor,
    // and the check follows that file while it is built (top down: a new project first, the station later)
    // no file open in the editor: the message says so
    await full.evaluate(() => window.host.close()); await pause();
    await step(0);
    await inFrame(() => document.getElementById("ex").click());
    await frame.waitForFunction(() => document.getElementById("m0").textContent.startsWith("Example logic and signals loaded."));
    check("full screen, example with no file in the editor: the message says so", (await inFrame(() => document.getElementById("m0").textContent)).includes("No SCD file is in use yet."));
    await full.evaluate(() => window.host.open('<?xml version="1.0" encoding="UTF-8"?><SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B"><Header id="new"/></SCL>')); await pause();
    await step(0);
    await inFrame(() => document.getElementById("ex").click());
    await frame.waitForFunction(() => document.getElementById("m0").textContent.startsWith("Example logic and signals loaded."));
    await inFrame(() => document.querySelector('#seg button[data-t="2"]').click());
    await step(1);
    check("full screen, example in a new project: the file of the editor stays in use", await inFrame(() => document.getElementById("scdName").textContent.includes("(open in the editor)") && document.getElementById("chkText").textContent.startsWith("0 of 8 signals are correct.")
      && Array.from(document.querySelectorAll("#chk .m")).every((m) => /^Logical node \w+ is not in the SCD file\.$/.test(m.textContent))), await inFrame(() => document.getElementById("chkText").textContent));
    await full.evaluate((text) => window.host.swap(text), fullBefore); await pause();
    check("full screen, example: the check passes once the station is built in the editor", (await inFrame(() => document.getElementById("chkText").textContent)) === "All 8 signals are in the SCD file.");
    // a file chosen with Browse; one button goes back to the file of the editor
    await (await frame.$("#scdFile")).uploadFile(path.join(ROOT, "examples", "20261217_NUCBX1.scd"));
    await frame.waitForFunction(() => document.getElementById("scdName").textContent === "20261217_NUCBX1.scd");
    check("full screen, Browse: its own file is in use, and the page says so", await inFrame(() => document.getElementById("hostText").textContent === "This is not the file open in the editor." && getComputedStyle(document.getElementById("hostUse")).display !== "none"));
    await full.evaluate(() => window.host.bump()); await pause();
    check("full screen, Browse: an edit in the editor does not replace it", await inFrame(() => document.getElementById("scdName").textContent === "20261217_NUCBX1.scd"));
    await inFrame(() => document.getElementById("hostUse").click());
    check("full screen: back to the file of the editor", await inFrame(() => document.getElementById("scdName").textContent.includes("(open in the editor)") && getComputedStyle(document.getElementById("hostUse")).display === "none"));
    await full.evaluate(() => window.host.close()); await pause();
    check("full screen, document closed: the page says so", (await inFrame(() => document.getElementById("hostText").textContent)).startsWith("No file is open in the editor.") && await inFrame(() => document.getElementById("scdName").textContent === ""));
    await inFrame(() => document.querySelector('#modes button[data-m="verify"]').click());
    check("full screen: the Signal test is there", await inFrame(() => !document.getElementById("v0").hidden && document.getElementById("pmain").hidden));
    check("full screen: the document was only read, no element defined, no error", (await full.evaluate(() => window.host.defined.length === 1)) && full.errors.length === 0, full.errors.join(" | "));

    // an editor that takes the plugin out of the page and puts a new one in: the work of the Logic test is kept
    await inFrame(() => document.querySelector('#modes button[data-m="plan"]').click());
    await full.evaluate(() => window.host.openAddress("../examples/20261217_NUCBX1.scd")); await pause();
    await inFrame(() => { document.querySelector('#seg button[data-t="1"]').click(); document.querySelector('#nav .step[data-k="1"]').click(); });
    await new Promise((r) => setTimeout(r, 400));
    await full.evaluate(() => window.host.remount());
    await full.waitForFunction(() => window.host.element.shadowRoot.querySelector("iframe"));
    const frame2 = await (await full.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
    await frame2.waitForFunction(() => window.logicTestStarted && document.getElementById("scdName").textContent.includes("(open in the editor)"));
    check("full screen, plugin put back by the editor: the work is kept", await frame2.evaluate(() => !document.getElementById("p1").hidden && document.getElementById("chkText").textContent === "All 7 signals are in the SCD file."
      && document.getElementById("formula").value === "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)" && document.querySelector('#seg button[data-t="1"]').classList.contains("a")),
      await frame2.evaluate(() => document.getElementById("chkText").textContent));
    await frame2.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    check("full screen, plugin put back: the diagram and the addresses are there", await frame2.evaluate(() => document.querySelectorAll('#draw [data-sig^="in"]').length === 6 && document.querySelector('#draw [data-sig="in0"]').value !== ""));

    check("full screen, plugin put back: the function in use is marked with its block, not as without one", await frame2.evaluate(() => { const on = document.querySelector("#fnList .fnrow.on");
      return !!on && on.querySelector(".fns").textContent === "Ready"; }), await frame2.evaluate(() => document.getElementById("fnList").textContent.slice(0, 200)));
    check("full screen, plugin put back: no false message about a changed file", await frame2.evaluate(() => { document.querySelector('#nav .step[data-k="2"]').click(); return !document.getElementById("m2").className.includes("bad"); }));
    // a damaged or hostile record of kept work: the page starts empty, and nothing from the record reaches the page
    for (const [what, record] of [["damaged", { v: 1, S: { n: 2, addr: null }, E: { gates: null } }],
      ["hostile", { v: 1, S: { smart: false, n: 1, addr: [""], out: "", cmd: "", type: 2, step: 0, src: { in: ["manual"], out: "manual", cmd: "manual" }, origin: "drawn", logicFile: null },
        E: { gates: { g1: { type: "AND", x: 400, y: 200, w: 86, name: '</text></g></svg><img id="planted" src="x">' } }, wires: [], out: null, seq: 1, typed: false, valid: false, v: { x: 0, y: 0, k: 1 }, fitted: true }, formula: "", name: "", plc: "" }]]) {
      const old = await (await full.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
      await old.evaluate((text) => window.addEventListener("pagehide", () => sessionStorage.setItem("stt-embed-work", text)), JSON.stringify(record));
      await full.evaluate(() => window.host.remount());
      await full.waitForFunction(() => window.host.element.shadowRoot.querySelector("iframe"));
      const next = await (await full.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
      await next.waitForFunction(() => window.logicTestStarted && document.getElementById("scdName").textContent.includes("(open in the editor)"), { timeout: 8000 }).catch(() => {});
      check(`full screen, ${what} record of kept work: the page starts empty`, await next.evaluate(() => window.logicTestStarted === true && !document.getElementById("p0").hidden
        // nothing drawn: the editor's example SCD file has one BehaviorDescription, so its six inputs fill the tiles
        && document.querySelectorAll('#draw [data-sig^="in"]').length === 6 && document.querySelector('#draw [data-sig="in0"]').value === "AA1D1Q01Q1QA1/CSWI1.Pos"
        && !document.getElementById("planted") && document.querySelectorAll("#draw .gate").length === 0 && sessionStorage.getItem("stt-embed-work") === null));
    }

    // ================================================================ version 2.1: the logic and the BehaviorDescription of a function modelling tool
    // the editor holds a station whose function is specified but not yet implemented; the logic comes from a file
    // in the IEC 61131-10 format; then the station is implemented in the editor, and the addresses follow it
    const FIX = (n) => fs.readFileSync(path.join(ROOT, "tests", "fixtures", n), "utf8");
    const implemented = FIX("synthetic_behavior.scd");
    const specified = implemented.replace(/(uuid="u-(xswi1|xswi2|cilo1)") iedName="DEMO1" ldInst="CTRL"/g, '$1 iedName="None"');
    const logicFile = path.join(work, "BayInterlock.xml"); fs.writeFileSync(logicFile, FIX("synthetic_logic_61131_10.xml"));
    const bdFrame = await (await full.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
    await bdFrame.waitForFunction(() => window.logicTestStarted);
    await full.evaluate((t) => window.host.open(t), specified); await pause();
    await bdFrame.evaluate(() => document.querySelector('#modes button[data-m="plan"]').click());
    await bdFrame.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    await (await bdFrame.$("#plcFile")).uploadFile(logicFile);
    await bdFrame.waitForFunction(() => document.getElementById("formula").value === "(Input1 and Input2)");
    check("2.1: the IEC 61131-10 file is read in the full screen", (await bdFrame.evaluate(() => document.getElementById("m0").textContent)).includes("Its signals come from the BehaviorDescription BayInterlock of the SCD file."));
    await bdFrame.evaluate(() => { document.querySelector('#seg button[data-t="2"]').click(); document.querySelector('#nav .step[data-k="1"]').click(); });
    const specText = await bdFrame.evaluate(() => document.getElementById("chk").innerText.replace(/\s+/g, " "));
    check("2.1: specified only, the check says why", specText.includes("Signals from the BehaviorDescription BayInterlock of the SCD file (S1/V1/B1/Interlocking).")
      && specText.includes("Logical node XSWI1 is specified for the function, but not implemented in an IED yet.") && specText.includes("Logical node CILO1 is specified for the function"), specText.slice(0, 160));
    check("2.1: specified only, the data reference shows in grey on step 2 and in the tiles", await bdFrame.evaluate(() => document.querySelectorAll("#chk .ck .a .spec").length === 3)
      && (await bdFrame.evaluate(() => { document.querySelector('#nav .step[data-k="0"]').click(); const p = Array.from(document.querySelectorAll("#draw input.ti")).map((i) => i.placeholder); document.querySelector('#nav .step[data-k="1"]').click(); return p; })).filter((p) => / · not in an IED yet$/.test(p)).length === 3);
    await full.evaluate((t) => window.host.swap(t), implemented); await pause();
    check("2.1: implemented in the editor, the addresses follow", (await bdFrame.evaluate(() => document.getElementById("chkText").textContent)) === "All 3 signals are in the SCD file."
      && (await bdFrame.evaluate(() => document.getElementById("dut").textContent)).includes("DEMO1"));
    await bdFrame.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    check("2.1: the tiles say where each address came from", await bdFrame.evaluate(() => Array.from(document.querySelectorAll("#draw text")).filter((t) => / · SCD file$/.test(t.textContent)).length === 3));
    await bdFrame.evaluate(() => { document.querySelector('#nav .step[data-k="2"]').click(); document.getElementById("gen").click(); });
    await bdFrame.waitForFunction(() => !document.getElementById("res").hidden);
    check("2.1: plan made, and the log names the BehaviorDescription", (await bdFrame.evaluate(() => document.getElementById("log").textContent)).includes("Signals from the BehaviorDescription BayInterlock of the SCD file (S1/V1/B1/Interlocking)"));
    await saved("Interlocking_test.json");
    // the same interlocking in two bays: the page asks which one, and takes its addresses
    const twoBays = implemented.replace('<Bay name="B2">', '<Bay name="B3"><Function name="Interlocking"><Private type="eIEC61850-6-100"><e6:BehaviorDescription name="BayInterlock" format="IEC 61131"><e6:InputVar varName="QB1_Pos" lnodeUuid="u-xswi2" doName="Pos" daName="stVal"/><e6:InputVar varName="QB2_Pos" lnodeUuid="u-xswi1" doName="Pos" daName="stVal"/><e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaOpn" daName="stVal"/></e6:BehaviorDescription></Private></Function></Bay><Bay name="B2">');
    await full.evaluate((t) => window.host.swap(t), twoBays); await pause();
    await bdFrame.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    const askText = await bdFrame.evaluate(() => document.getElementById("chk").innerText.replace(/\s+/g, " "));
    check("2.1: two bays fit, the page asks which one", askText.startsWith("2 BehaviorDescriptions of the SCD file fit this logic. Choose the one to test:") && await bdFrame.evaluate(() => document.querySelectorAll("#chk select[data-bd] option").length === 3), askText.slice(0, 120));
    await bdFrame.evaluate(() => { const sel = document.querySelector("#chk select[data-bd]"); sel.value = "S1/V1/B3/Interlocking/BayInterlock"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
    check("2.1: the chosen bay gives the addresses", (await bdFrame.evaluate(() => document.getElementById("chk").innerText)).includes("DEMO1CTRL/CILO1.EnaOpn.stVal")
      && (await bdFrame.evaluate(() => document.getElementById("chkText").textContent)) === "All 3 signals are in the SCD file.");
    await full.evaluate((t) => window.host.swap(t), implemented); await pause();

    // the short screen takes them too
    const shortPage = await browser.newPage();
    await watch(shortPage);
    await shortPage.goto(base + "/host/index.html?plugin=" + encodeURIComponent("../plugin/index.js?screen=compact"));
    await shortPage.waitForFunction(() => window.hostReady);
    await shortPage.evaluate((t) => window.host.open(t), implemented);
    await (await shortPage.evaluateHandle(() => window.host.element.shadowRoot.getElementById("file"))).uploadFile(logicFile);
    await shortPage.waitForFunction(() => window.host.element.shadowRoot.getElementById("fileSt").textContent.startsWith("✓"));
    await new Promise((r) => setTimeout(r, 300));
    check("2.1: the short screen fills the addresses from the document", await shortPage.evaluate(() => { const r = window.host.element.shadowRoot;
      return r.querySelector('input[data-key="in0"]').value === "DEMO1CTRL/XSWI1.Pos.stVal" && r.querySelector('[data-src="in0"]').textContent === "SCL file"
        && r.getElementById("formulaSt").textContent.includes("Signals from the BehaviorDescription BayInterlock") && r.getElementById("sum").textContent.startsWith("All 3 signals"); }));
    // a logic file with two blocks: the short screen lists them and reads the one chosen
    const ten = FIX("synthetic_logic_61131_10.xml"), fbOne = ten.match(/<FunctionBlock [\s\S]*?<\/FunctionBlock>/)[0];
    const twoBlocks = path.join(work, "TwoBlocks.xml"); fs.writeFileSync(twoBlocks, ten.replace(fbOne, fbOne + fbOne.replace('name="BayInterlock"', 'name="OtherBay"')));
    await (await shortPage.evaluateHandle(() => window.host.element.shadowRoot.getElementById("file"))).uploadFile(twoBlocks);
    await new Promise((r) => setTimeout(r, 500));
    check("many blocks, short screen: the list shows both, the first is read", await shortPage.evaluate(() => { const r = window.host.element.shadowRoot, sel = r.getElementById("blocks");
      return !sel.hidden && Array.from(sel.options).map((o) => o.value).join() === "BayInterlock,OtherBay" && sel.value === "BayInterlock" && r.getElementById("msg").textContent.includes("The file holds 2 logic blocks. This is BayInterlock"); }));
    await shortPage.evaluate(() => { const sel = window.host.element.shadowRoot.getElementById("blocks"); sel.value = "OtherBay"; sel.dispatchEvent(new Event("change")); });
    await new Promise((r) => setTimeout(r, 300));
    check("many blocks, short screen: the chosen block is read", await shortPage.evaluate(() => window.host.element.shadowRoot.getElementById("msg").textContent.includes("This is OtherBay")));
    // the short screen plans every ready function in one file
    const shortBefore = await shortPage.evaluate(() => window.madeFiles.length);
    await shortPage.evaluate(() => window.host.element.shadowRoot.getElementById("planAll").click());
    const shortMany = JSON.parse(await lastFile(shortPage, shortBefore + 1));
    check("many, short screen: every ready function in one file", shortMany.testCases.length >= 1 && await shortPage.evaluate(() => /^Functions\.json: \d+ test cases?,/.test(window.host.element.shadowRoot.getElementById("msg").textContent)),
      await shortPage.evaluate(() => window.host.element.shadowRoot.getElementById("msg").textContent));
    // the function list of the short screen: grouped by voltage level and bay, a function, and new logic
    const fnOpts = await shortPage.evaluate(() => { const sel = window.host.element.shadowRoot.getElementById("fnSel");
      return { hidden: window.host.element.shadowRoot.getElementById("fnRow").hidden, groups: Array.from(sel.querySelectorAll("optgroup")).map((g) => g.label), opts: Array.from(sel.options).map((o) => o.textContent) }; });
    check("functions, short screen: grouped by voltage level and bay, with new logic", !fnOpts.hidden && fnOpts.groups.join("|") === "Voltage level V1, bay B1|Voltage level V1, bay B2"
      && fnOpts.opts.includes("Pending (PendingInterlock): addresses missing") && fnOpts.opts[fnOpts.opts.length - 1] === "New logic, not in the SCD file", JSON.stringify(fnOpts));
    const choose = (v) => shortPage.evaluate((v) => { const sel = window.host.element.shadowRoot.getElementById("fnSel"); sel.value = v; sel.dispatchEvent(new Event("change")); }, v);
    await choose(""); await new Promise((r) => setTimeout(r, 300));
    check("functions, short screen: new logic clears the formula and binds nothing", await shortPage.evaluate(() => { const r = window.host.element.shadowRoot;
      return r.getElementById("formula").value === "" && r.getElementById("fnSel").value === "" && r.getElementById("msg").textContent.startsWith("New logic, not in the SCD file") && r.querySelector('input[data-key="in0"]').value === ""; }));
    await choose("S1/V1/B1/Interlocking/BayInterlock"); await new Promise((r) => setTimeout(r, 300));
    check("functions, short screen: a function with a block reads that block and its signals", await shortPage.evaluate(() => { const r = window.host.element.shadowRoot;
      return r.getElementById("formula").value === "(Input1 and Input2)" && r.getElementById("fnSel").value === "S1/V1/B1/Interlocking/BayInterlock" && r.querySelector('input[data-key="in0"]').value === "DEMO1CTRL/XSWI1.Pos.stVal"; }) && shortPage.errors.length === 0, shortPage.errors.join(" | "));
    // an SCD file without the function modelling part (a user picks the wrong SCD file): both screens say why no address comes
    const plain = implemented.replace(/<Private type="eIEC61850-6-100">[\s\S]*?<\/Private>/g, "");
    await full.evaluate((t) => window.host.swap(t), plain); await pause();
    await bdFrame.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    const noneText = await bdFrame.evaluate(() => document.getElementById("chk").textContent.replace(/\s+/g, " ").trim());
    check("2.1: no fitting BehaviorDescription, the full screen says so", plain !== implemented && noneText.startsWith("This SCD file has no BehaviorDescription that fits the logic BayInterlock, so it gives no addresses."), noneText.slice(0, 160));
    await shortPage.evaluate((t) => window.host.swap(t), plain); await new Promise((r) => setTimeout(r, 500));
    check("2.1: no fitting BehaviorDescription, the short screen says so", await shortPage.evaluate(() => window.host.element.shadowRoot.getElementById("formulaSt").textContent.includes("The open document has no BehaviorDescription that fits this logic")));
    await full.evaluate((t) => window.host.swap(t), implemented); await pause();
    check("2.1: no error on either screen", shortPage.errors.length === 0 && full.errors.length === 0, shortPage.errors.concat(full.errors).join(" | "));

    // the website: the SCD file can be imported on the first step, before the logic, and says what it describes
    const first = await browser.newPage();
    await watch(first);
    await first.goto(base + "/index.html");
    await first.waitForFunction(() => window.logicTestStarted);
    const scdFirst = path.join(work, "station_behavior.scd"); fs.writeFileSync(scdFirst, implemented);
    check("website alone: no Browse on step 2, the example SCD file is offered on step 1", await first.evaluate(() => getComputedStyle(document.getElementById("scdBrowse")).display === "none" && document.getElementById("exScd").offsetParent !== null && document.getElementById("exScd").closest("#p0") !== null));
    check("in an editor: Browse on step 2 stays, the example SCD file is offered on step 1", await bdFrame.evaluate(() => getComputedStyle(document.getElementById("scdBrowse")).display !== "none" && getComputedStyle(document.getElementById("exScd")).display !== "none" && getComputedStyle(document.getElementById("exScd").parentElement).display !== "none" && document.getElementById("exScd").closest("#p0") !== null));
    check("SCD on the first step: the button is there", await first.evaluate(() => getComputedStyle(document.getElementById("scdBtn0")).display !== "none" && document.getElementById("scdLine").hidden));
    await (await first.$("#scdFile0")).uploadFile(scdFirst);
    await first.waitForFunction(() => !document.getElementById("scdLine").hidden);
    const lineText = await first.evaluate(() => document.getElementById("scdLine").textContent);
    check("SCD on the first step: it names the BehaviorDescription and its variables", lineText.startsWith("SCD file: station_behavior.scd. 2 functions fit the drawing. Choose the one to test in the list below.") && await first.evaluate(() => document.getElementById("scdName").textContent === "station_behavior.scd"), lineText);
    // no logic file yet: two BehaviorDescriptions fit an empty drawing, so the page lists the functions; the chosen one fills the tiles
    check("SCD first, nothing drawn: the function list names both, by voltage level and bay, and offers new logic", await first.evaluate(() => !document.getElementById("fnCard").hidden
      && document.querySelectorAll("#fnList .fnrow:not(.fnnew)").length === 2 && document.querySelector("#fnList .fnvl").textContent === "Voltage level V1"
      && document.querySelector("#fnList .fnbay").textContent === "Bay B1" && !!document.querySelector("#fnList .fnnew") && document.getElementById("fnCount").textContent === "2 functions, 0 ready to test"),
      await first.evaluate(() => document.getElementById("fnList").textContent));
    await first.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B1/Interlocking/BayInterlock"]').click());
    check("SCD first, one chosen: the tiles take its signals, three inputs", await first.evaluate(() => document.getElementById("nSel").value === "3" && document.querySelectorAll("#draw input.ti")[1].value === "DEMO1CTRL/XSWI1.Pos.stVal"
      && Array.from(document.querySelectorAll("#draw text")).filter((t) => / · SCD file$/.test(t.textContent)).length === 4) && (await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("Import its logic file to draw the gates, or draw them."));
    await first.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    check("SCD first, one chosen: every signal is in the SCD file", (await first.evaluate(() => document.getElementById("chkText").textContent)) === "All 4 signals are in the SCD file.");
    await first.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    check("SCD first: the line says which variable each tile takes", (await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("Input1 is QB1_Pos, Input2 is QB2_Pos, Input3 is Spare, Output1 is EnaCls."));
    const setInputs = (k) => first.evaluate((k) => { const sel = document.getElementById("nSel"); sel.value = String(k); sel.dispatchEvent(new Event("change", { bubbles: true })); }, k);
    await setInputs(4);
    check("SCD first: the user's number of inputs stays, and the line says why no signal is taken", await first.evaluate(() => document.getElementById("nSel").value === "4")
      && (await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("has 3 inputs, and the drawing has 4. Set Inputs to 3 to use its signals."));
    check("SCD first: while it waits, the one that fits four inputs is offered (none here), the line says so", !(await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("Or use one"));
    await setInputs(2);
    check("SCD first: two inputs, the one with two inputs is offered while BayInterlock waits", (await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("Or use one that fits the drawing:")
      && await first.evaluate(() => Array.from(document.querySelectorAll("#scdLine select[data-bd] option")).map((o) => o.value).join() === ",S1/V1/B2/Pending/PendingInterlock"));
    await setInputs(3);
    check("SCD first: back to three inputs, its signals again", (await first.evaluate(() => document.getElementById("scdLine").textContent)).includes("Input1 is QB1_Pos"));
    await (await first.$("#plcFile")).uploadFile(logicFile);
    await first.waitForFunction(() => document.getElementById("formula").value === "(Input1 and Input2)");
    check("SCD on the first step, then the logic: the addresses fill the tiles", (await first.evaluate(() => document.getElementById("scdLine").textContent)).startsWith("SCD file: station_behavior.scd. Signals from the BehaviorDescription BayInterlock (S1/V1/B1/Interlocking): Input1 is QB1_Pos, Input2 is QB2_Pos, Output1 is EnaCls.")
      && await first.evaluate(() => Array.from(document.querySelectorAll("#draw text")).filter((t) => / · SCD file$/.test(t.textContent)).length === 3)
      && (await first.evaluate(() => document.getElementById("m0").textContent)).includes("Its signals come from the BehaviorDescription BayInterlock"));
    await first.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    check("SCD on the first step: the second step has it, and every signal is found", (await first.evaluate(() => document.getElementById("chkText").textContent)) === "All 3 signals are in the SCD file.");
    await first.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    await first.evaluate(() => document.getElementById("clear").click());
    check("SCD on the first step: the drawing cleared, the chosen BehaviorDescription stays", (await first.evaluate(() => document.getElementById("scdLine").textContent)).startsWith("SCD file: station_behavior.scd. Signals from the BehaviorDescription BayInterlock") && first.errors.length === 0, first.errors.join(" | "));
    // another SCD file in which the chosen function is not: the binding ends and the page asks again, never stuck
    const scdOther = path.join(work, "station_other.scd"); fs.writeFileSync(scdOther, implemented.replace('<Bay name="B1">', '<Bay name="B7">'));
    await (await first.$("#scdFile0")).uploadFile(scdOther); await new Promise((r) => setTimeout(r, 800));
    const otherLine = await first.evaluate(() => document.getElementById("scdLine").textContent);
    check("another SCD file: the binding ends, the page offers its functions", otherLine.includes("functions fit the drawing. Choose the one to test in the list below.") && await first.evaluate(() => document.querySelectorAll("#fnList .fnrow:not(.fnnew)").length === 2
      && document.querySelector("#fnList .fnbay").textContent === "Bay B7" && !document.querySelector("#fnList .fnrow.on")), otherLine);
    // a logic file with three blocks on the website: the list, the chosen block, a block that cannot be read, and an edit
    const plcText = FIX("synthetic_logic.xml"), pouOne = plcText.match(/<pou [\s\S]*?<\/pou>/)[0];
    const threeBlocks = path.join(work, "ThreeBlocks.xml");
    fs.writeFileSync(threeBlocks, plcText.replace(pouOne, pouOne + pouOne.replace('name="SYNTHETIC"', 'name="Second"').replace(/typeName="AND"/g, 'typeName="OR"')
      + pouOne.replace('name="SYNTHETIC"', 'name="Broken"').replace(/<outVariable [\s\S]*?<\/outVariable>/, (o) => o.replace(/<connectionPointIn>[\s\S]*?<\/connectionPointIn>/, "<connectionPointIn/>"))));
    await (await first.$("#plcFile")).uploadFile(threeBlocks); await new Promise((r) => setTimeout(r, 600));
    const firstFormula = await first.evaluate(() => document.getElementById("formula").value);
    check("many blocks, website: the list shows the three, the first is read", await first.evaluate(() => { const sel = document.getElementById("blockSel");
      return !sel.hidden && Array.from(sel.options).map((o) => o.value).join() === "SYNTHETIC,Second,Broken" && sel.value === "SYNTHETIC" && document.getElementById("m0").textContent.startsWith("The file holds 3 logic blocks. This is SYNTHETIC"); }));
    const pick = (v) => first.evaluate((v) => { const sel = document.getElementById("blockSel"); sel.value = v; sel.dispatchEvent(new Event("change")); }, v);
    await pick("Second"); await new Promise((r) => setTimeout(r, 300));
    check("many blocks, website: the chosen block is read", (await first.evaluate(() => document.getElementById("formula").value)) === firstFormula.replace(/and/g, "or"));
    await pick("Broken"); await new Promise((r) => setTimeout(r, 300));
    check("many blocks, website: a block that cannot be read says so, by name", (await first.evaluate(() => document.getElementById("m0").textContent)).startsWith("The logic block Broken: "));
    await pick("Second"); await new Promise((r) => setTimeout(r, 300));
    // a file whose first block cannot be read: the first block that can is shown
    const brokenFirst = path.join(work, "BrokenFirst.xml"), threeText = fs.readFileSync(threeBlocks, "utf8"), bPou = threeText.match(/<pou name="Broken"[\s\S]*?<\/pou>/)[0];
    fs.writeFileSync(brokenFirst, threeText.replace(bPou, "").replace(pouOne, bPou + pouOne));
    await (await first.$("#plcFile")).uploadFile(brokenFirst); await new Promise((r) => setTimeout(r, 600));
    check("many blocks, website: a broken first block is passed over", await first.evaluate(() => document.getElementById("blockSel").value === "SYNTHETIC" && document.getElementById("m0").textContent.startsWith("The file holds 3 logic blocks. This is SYNTHETIC")));
    await first.evaluate(() => document.getElementById("clear").click());
    check("many blocks, website: after an edit the list stays, and asks for a block", await first.evaluate(() => { const sel = document.getElementById("blockSel"); return !sel.hidden && sel.options[0].value === "" && sel.options.length === 4; }) && first.errors.length === 0, first.errors.join(" | "));

    // the command suggested from the SCD file, on the page: the CSWI of the switch whose interlocking gives Output1
    const cmdPage = await browser.newPage();
    await watch(cmdPage);
    await cmdPage.goto(base + "/index.html");
    await cmdPage.waitForFunction(() => window.logicTestStarted);
    await (await cmdPage.$("#scdFile0")).uploadFile(path.join(ROOT, "examples", "20261217_NUCBX1.scd"));
    await (await cmdPage.$("#plcFile")).uploadFile(LOGIC);
    await cmdPage.waitForFunction(() => document.querySelectorAll("#draw input.ti").length > 1 && document.querySelectorAll("#draw input.ti")[0].value !== "");
    const cmdTile = () => cmdPage.evaluate(() => ({ value: document.querySelector('#draw [data-sig="cmd"]').value, label: Array.from(document.querySelectorAll("#draw text")).map((t) => t.textContent).find((t) => t === "Command" || t.startsWith("Command ·")) }));
    let ct = await cmdTile();
    check("command, page: the SCD file suggests the CSWI of the same switch", ct.value === COMMAND && ct.label === "Command · suggested by the SCD file", JSON.stringify(ct));
    await cmdPage.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    check("command, page: the signal check says it is a suggestion", await cmdPage.evaluate(() => document.getElementById("chk").textContent.includes("Suggested: the control node (CSWI)")));
    await cmdPage.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    await cmdPage.evaluate((a) => { const i = document.querySelector('#draw [data-sig="cmd"]'); i.value = a; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }, "AA1D1Q01Q1QB1/CSWI2.Pos");
    await cmdPage.evaluate(() => document.querySelector('#seg button[data-t="1"]').click());
    await cmdPage.evaluate(() => document.querySelector('#seg button[data-t="2"]').click());
    ct = await cmdTile();
    check("command, page: a command typed by the user stays", ct.value === "AA1D1Q01Q1QB1/CSWI2.Pos" && !ct.label.includes("suggested") && cmdPage.errors.length === 0, JSON.stringify(ct) + cmdPage.errors.join(" | "));
    // emptied on purpose: no command, also after the signal check
    await cmdPage.evaluate(() => { const i = document.querySelector('#draw [data-sig="cmd"]'); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); });
    await cmdPage.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    await cmdPage.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    check("command, page: a command emptied by the user stays empty", (await cmdTile()).value === "" && await cmdPage.evaluate(() => !document.getElementById("chk").textContent.includes("Send1")));
    await cmdPage.close();
    // the suggestion follows Output1, and the tile shows it at once
    const cmd2 = await browser.newPage();
    await watch(cmd2);
    await cmd2.goto(base + "/index.html");
    await cmd2.waitForFunction(() => window.logicTestStarted);
    await (await cmd2.$("#scdFile0")).uploadFile(path.join(ROOT, "examples", "20261217_NUCBX1.scd"));
    await (await cmd2.$("#plcFile")).uploadFile(LOGIC);
    await cmd2.waitForFunction(() => document.querySelector('#draw [data-sig="cmd"]').value !== "");
    await cmd2.evaluate(() => { const i = document.querySelector('#draw [data-sig="out"]'); i.value = "AA1D1Q01Q1QB1/XSWI1.Pos.stVal"; i.dispatchEvent(new Event("input", { bubbles: true })); });
    check("command, page: the suggestion goes when Output1 is no interlocking node, the tile shows it", await cmd2.evaluate(() => document.querySelector('#draw [data-sig="cmd"]').value === ""
      && document.querySelector('#draw [data-role="cmd"]').textContent === "Command"));
    await cmd2.evaluate(() => { const i = document.querySelector('#draw [data-sig="out"]'); i.value = "AA1D1Q01Q1QB1/CILO1.EnaOpn.stVal"; i.dispatchEvent(new Event("input", { bubbles: true })); });
    check("command, page: and comes back with the interlocking node", await cmd2.evaluate(() => document.querySelector('#draw [data-sig="cmd"]').value === "AA1D1Q01Q1QB1/CSWI1.Pos"
      && document.querySelector('#draw [data-role="cmd"]').textContent === "Command · suggested by the SCD file") && cmd2.errors.length === 0, cmd2.errors.join(" | "));
    await cmd2.close();
    // the function list of the page: a function chosen first keeps its place when the logic file comes, new logic binds nothing
    const fnPage = await browser.newPage();
    await watch(fnPage);
    await fnPage.goto(base + "/index.html");
    await fnPage.waitForFunction(() => window.logicTestStarted);
    await (await fnPage.$("#scdFile0")).uploadFile(scdFirst); await fnPage.waitForFunction(() => !document.getElementById("fnCard").hidden);
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B1/Interlocking/BayInterlock"]').click());
    check("functions, page: a function with no logic file takes its signals, the row is marked", await fnPage.evaluate(() => document.getElementById("nSel").value === "3"
      && document.querySelector("#fnList .fnrow.on .fnn").textContent === "Interlocking" && document.getElementById("m0").textContent.startsWith("BayInterlock: its signals fill the tiles. Draw its gates, or import its logic file.")
      && document.querySelectorAll("#draw input.ti")[1].value === "DEMO1CTRL/XSWI1.Pos.stVal"), await fnPage.evaluate(() => [document.getElementById("nSel").value, (document.querySelector("#fnList .fnrow.on .fnn") || {}).textContent, document.getElementById("m0").textContent, Array.from(document.querySelectorAll("#draw input.ti")).map((t) => t.value).join()].join(" | ")));
    await (await fnPage.$("#plcFile")).uploadFile(logicFile);
    await fnPage.waitForFunction(() => document.getElementById("formula").value === "(Input1 and Input2)");
    check("functions, page: the logic file then gives the block, the function stays chosen, it is ready", await fnPage.evaluate(() => document.querySelector("#fnList .fnrow.on .fnn").textContent === "Interlocking"
      && document.querySelector("#fnList .fnrow.on .fns").textContent === "Ready" && document.getElementById("fnCount").textContent === "2 functions, 1 ready to test"));
    // one plan for the ticked functions: only ready ones can be ticked; the file holds a test case for each
    check("many, page: only the ready function can be ticked", await fnPage.evaluate(() => document.querySelectorAll("#fnList [data-sel]:not(:disabled)").length === 1
      && document.querySelector("#fnPlan").disabled && document.getElementById("fnSelText").textContent === "0 of 1 ready function ticked"));
    await fnPage.evaluate(() => document.getElementById("fnAll").click());
    const before = await fnPage.evaluate(() => window.madeFiles.length);
    await fnPage.evaluate(() => document.getElementById("fnPlan").click());
    const manyFile = JSON.parse(await lastFile(fnPage, before + 1));
    check("many, page: tick every ready function, plan them, one file", manyFile.testCases.length === 1 && manyFile.testCases[0].name === "BayInterlock"
      && await fnPage.evaluate(() => document.getElementById("m0").textContent.startsWith("Functions.json: 1 test case,") && document.getElementById("fnSelText").textContent === "1 of 1 ready function ticked"));
    await fnPage.evaluate(() => document.getElementById("fnAll").click());
    await fnPage.evaluate(() => document.querySelector("#fnList .fnnew").click());
    check("functions, page: new logic keeps the logic file's logic, unbound, its addresses now the user's", await fnPage.evaluate(() => document.getElementById("formula").value === "(Input1 and Input2)"
      && document.querySelector("#fnList .fnrow.on").classList.contains("fnnew") && document.getElementById("scdLine").textContent.includes("New logic, not in the SCD file")
      && document.querySelectorAll("#draw input.ti")[1].value === "DEMO1CTRL/XSWI1.Pos.stVal" && !Array.from(document.querySelectorAll("#draw text")).some((t) => / · SCD file$/.test(t.textContent))),
      await fnPage.evaluate(() => document.getElementById("formula").value + " | " + document.getElementById("scdLine").textContent));
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B1/Interlocking/BayInterlock"]').click());
    check("functions, page: an unchanged logic kept from a block is that block again in one click", await fnPage.evaluate(() => document.querySelector("#fnList .fnrow.on .fnn").textContent === "Interlocking"
      && document.getElementById("scdLine").textContent.includes("Signals from the BehaviorDescription BayInterlock")), await fnPage.evaluate(() => document.getElementById("m0").textContent));
    await fnPage.evaluate(() => document.querySelector("#fnList .fnnew").click());
    await fnPage.select("#nSel", "3"); await fnPage.evaluate(() => document.getElementById("nSel").dispatchEvent(new Event("change")));
    check("functions, page: new logic stays unbound when the inputs change", await fnPage.evaluate(() => document.getElementById("scdLine").textContent.includes("New logic, not in the SCD file")
      && !Array.from(document.querySelectorAll("#draw text")).some((t) => / · SCD file$/.test(t.textContent))));
    await fnPage.type("#fnFind", "pending"); await new Promise((r) => setTimeout(r, 300));
    check("functions, page: the search keeps the matching functions", await fnPage.evaluate(() => Array.from(document.querySelectorAll("#fnList .fnrow:not(.fnnew)")).map((b) => b.querySelector(".fnn").textContent).join() === "Pending")
      && fnPage.errors.length === 0, fnPage.errors.join(" | "));
    // work in hand that fits a function is bound, not cleared; work that does not fit is cleared only on a second click
    await fnPage.evaluate(() => { const f = document.getElementById("fnFind"); f.value = ""; f.dispatchEvent(new Event("input")); });
    await fnPage.evaluate(() => document.getElementById("manual").click());
    await fnPage.select("#nSel", "3"); await fnPage.evaluate(() => document.getElementById("nSel").dispatchEvent(new Event("change")));
    await fnPage.evaluate(() => { const f = document.getElementById("formula"); f.value = "Input1 and (Input2 or Input3)"; f.dispatchEvent(new Event("input")); });
    await new Promise((r) => setTimeout(r, 400));
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B1/Interlocking/BayInterlock"]').click());
    check("functions, page: a typed formula that fits is kept and bound", await fnPage.evaluate(() => document.getElementById("formula").value === "Input1 and (Input2 or Input3)"
      && document.querySelector("#fnList .fnrow.on").getAttribute("aria-pressed") === "true" && document.getElementById("scdLine").textContent.includes("Signals from the BehaviorDescription BayInterlock")),
      await fnPage.evaluate(() => document.getElementById("formula").value + " | " + document.getElementById("m0").textContent));
    check("functions, page: the message offers the function's block on a second click", (await fnPage.evaluate(() => document.getElementById("m0").textContent)).endsWith("Choose it again to read its logic block BayInterlock instead."));
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B2/Pending/PendingInterlock"]').click());
    check("functions, page: a formula that does not fit is not cleared on the first click", await fnPage.evaluate(() => document.getElementById("formula").value === "Input1 and (Input2 or Input3)"
      && document.getElementById("m0").textContent.startsWith("PendingInterlock has 2 inputs, and your logic has 3. Choose it again")), await fnPage.evaluate(() => document.getElementById("m0").textContent));
    // an edit between the two clicks asks again
    await fnPage.evaluate(() => { const f = document.getElementById("formula"); f.value = "Input1 or Input2 or Input3"; f.dispatchEvent(new Event("input")); });
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B2/Pending/PendingInterlock"]').click());
    check("functions, page: after an edit the second click asks again", await fnPage.evaluate(() => document.getElementById("formula").value === "Input1 or Input2 or Input3"
      && document.getElementById("m0").textContent.startsWith("PendingInterlock has 2 inputs")));
    await fnPage.evaluate(() => document.querySelector('#fnList [data-fn="S1/V1/B2/Pending/PendingInterlock"]').click());
    check("functions, page: the second click starts the function", await fnPage.evaluate(() => document.getElementById("formula").value === "" && document.getElementById("nSel").value === "2"
      && document.querySelector("#fnList .fnrow.on .fnn").textContent === "Pending") && fnPage.errors.length === 0, fnPage.errors.join(" | "));
    await fnPage.evaluate(() => document.getElementById("manual").click());
    await fnPage.evaluate(() => { const f = document.getElementById("formula"); f.value = "Input1 and Input2"; f.dispatchEvent(new Event("input")); });
    await fnPage.evaluate(() => document.querySelector("#fnList .fnnew").click());
    check("functions, page: new logic keeps the work in hand, unbound, with its addresses", await fnPage.evaluate(() => document.getElementById("formula").value === "Input1 and Input2"
      && document.querySelector("#fnList .fnrow.on").classList.contains("fnnew") && document.getElementById("scdLine").textContent.includes("New logic, not in the SCD file")
      && document.getElementById("m0").textContent.includes("Your logic and its addresses stay")), await fnPage.evaluate(() => document.getElementById("formula").value + " | " + document.getElementById("m0").textContent));
    await fnPage.close();
    // EnaOpn and EnaCls written by one result: the page shows Output2, binds it from the SCD file and checks it
    const twoScdText = implemented.replace('<e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/>',
      '<e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/><e6:OutputVar varName="EnaOpn" lnodeUuid="u-cilo1" doName="EnaOpn" daName="stVal" dataName="CILO1.EnaOpn.stVal"/>');
    const twoLogicText = FIX("synthetic_logic_61131_10.xml").replace('<Variable name="EnaCls">', '<Variable name="EnaOpn"><Type><TypeName>BOOL</TypeName></Type></Variable><Variable name="EnaCls">')
      .replace("</Network>", '<FbdObject identifier="EnaOpn" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject></Network>');
    const twoScdFile = path.join(work, "two_outputs.scd"), twoLogicFile = path.join(work, "TwoOutputs.xml");
    fs.writeFileSync(twoScdFile, twoScdText); fs.writeFileSync(twoLogicFile, twoLogicText);
    const two = await browser.newPage(); await watch(two);
    await two.goto(base + "/index.html"); await two.waitForFunction(() => window.logicTestStarted);
    await (await two.$("#scdFile0")).uploadFile(twoScdFile); await new Promise((r) => setTimeout(r, 500));
    await (await two.$("#plcFile")).uploadFile(twoLogicFile); await new Promise((r) => setTimeout(r, 600));
    check("two outputs, website: Output2 is drawn and bound from the SCD file", await two.evaluate(() => { const o2 = document.querySelector('#draw input[data-sig="o2"]');
      return !!o2 && o2.value === "DEMO1CTRL/CILO1.EnaOpn.stVal" && document.getElementById("scdLine").textContent.includes("Output1 is EnaCls, Output2 is EnaOpn."); }));
    await two.evaluate(() => document.querySelector('#nav .step[data-k="1"]').click());
    check("two outputs, website: the check lists Output2", (await two.evaluate(() => document.getElementById("chkText").textContent)) === "All 4 signals are in the SCD file." && await two.evaluate(() => Array.from(document.querySelectorAll("#chk .ck b")).some((b) => b.textContent === "Output2")));
    await two.evaluate(() => document.querySelector('#nav .step[data-k="0"]').click());
    await two.evaluate(() => document.getElementById("clear").click());
    check("two outputs, website: after an edit Output2 stays, bound by name", await two.evaluate(() => document.querySelector('#draw input[data-sig="o2"]') && document.querySelector('#draw input[data-sig="o2"]').value === "DEMO1CTRL/CILO1.EnaOpn.stVal") && two.errors.length === 0, two.errors.join(" | "));
    await two.close();

    // the drawing of an imported logic with negated inputs: no wire runs behind a NOT gate, and no two wires share a vertical part
    const wiresPage = await browser.newPage(); await watch(wiresPage); await wiresPage.setViewport({ width: 1400, height: 900 });
    await wiresPage.goto(base + "/index.html"); await wiresPage.waitForFunction(() => window.logicTestStarted);
    const BUSBAR = path.join(ROOT, "examples", "double_busbar");
    await (await wiresPage.$("#scdFile0")).uploadFile(path.join(BUSBAR, "double_busbar_2_in_IEDs.scd")); await new Promise((r) => setTimeout(r, 500));
    await (await wiresPage.$("#plcFile")).uploadFile(path.join(BUSBAR, "double_busbar_logic.xml")); await new Promise((r) => setTimeout(r, 600));
    // the file dialog offers .ssd, and an .ssd without IEDs is read: four functions, none ready
    check("Import SCD file accepts .ssd", await wiresPage.evaluate(() => ["scdFile0", "scdFile"].every((id) => document.getElementById(id).accept.split(",").includes(".ssd"))));
    await (await wiresPage.$("#scdFile0")).uploadFile(path.join(BUSBAR, "double_busbar_1_specified.ssd")); await new Promise((r) => setTimeout(r, 600));
    check("a specification (.ssd) is read", await wiresPage.evaluate(() => /4 functions, 0 ready to test/.test(document.body.innerText)));
    await (await wiresPage.$("#scdFile0")).uploadFile(path.join(BUSBAR, "double_busbar_2_in_IEDs.scd")); await new Promise((r) => setTimeout(r, 600));
    for (const sw of ["QB1", "QB2"]) {
      await wiresPage.evaluate((id) => document.querySelector(`#fnList [data-fn="${id}"]`).click(), `DEMO/E1/Q01/Interlocking/${sw}/${sw}_Interlocking`); await new Promise((r) => setTimeout(r, 300));
      const seen = await wiresPage.evaluate(() => {
        const parts = Array.from(document.querySelectorAll("#draw path.hit")).map((p) => {
          let x = 0, y = 0; const list = [];
          for (const [, c, a, b] of p.getAttribute("d").matchAll(/([MHhV])(-?[\d.]+)(?:,(-?[\d.]+))?/g)) {
            const nx = c === "M" || c === "H" ? +a : c === "h" ? x + +a : x, ny = c === "M" ? +b : c === "V" ? +a : y;
            if (c !== "M") list.push([Math.min(x, nx), Math.min(y, ny), Math.max(x, nx), Math.max(y, ny)]);
            x = nx; y = ny;
          }
          return list;
        });
        const nots = Array.from(document.querySelectorAll("#draw .gate")).filter((g) => /^NOT/.test(g.textContent)).map((g) => { const r = g.querySelector("rect"), v = (n) => +r.getAttribute(n); return [v("x") + 1, v("y") + 1, v("x") + v("width") - 1, v("y") + v("height") - 1]; });
        const cross = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3], wide = (p) => [p[0] - .1, p[1] - .1, p[2] + .1, p[3] + .1];
        const uprights = parts.map((l) => l.filter((p) => p[0] === p[2] && p[3] > p[1]));
        return { nots: nots.length, behind: parts.flat().filter((p) => nots.some((n) => cross(wide(p), n))).length,
          shared: uprights.flatMap((l, i) => l.filter((p) => uprights.some((m, j) => j > i && m.some((q) => q[0] === p[0] && q[1] < p[3] && p[1] < q[3])))).length };
      });
      check(`double busbar, ${sw}: every wire of the drawing can be followed`, seen.nots === 4 && seen.behind === 0 && seen.shared === 0, JSON.stringify(seen));
    }
    check("double busbar: the page is not wider than the window", await wiresPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && wiresPage.errors.length === 0);
    await wiresPage.close();

    check("full screen in an editor: no Import SCD file button", await bdFrame.evaluate(() => getComputedStyle(document.getElementById("scdBtn0")).display === "none" && !document.getElementById("scdLine").hidden));

    // the website outside a frame is as before: no note about an editor
    check("website alone: no editor note", await sitePage.evaluate(() => document.getElementById("hostNote").hidden && !document.documentElement.dataset.embed));

    // a frame that cannot start: the short screen takes its place
    const blocked = await browser.newPage();
    await watch(blocked);
    await blocked.setRequestInterception(true);
    blocked.on("request", (r) => (r.url().includes("index.html?embed=1") ? r.abort() : r.continue()));
    await blocked.goto(base + "/host/index.html");
    await blocked.waitForFunction(() => window.hostReady);
    await blocked.evaluate(() => window.host.openAddress("../examples/20261217_NUCBX1.scd"));
    await blocked.waitForFunction(() => { const r = window.host.element.shadowRoot; return r.getElementById("formula") && !r.querySelector("iframe"); }, { timeout: 20000 });
    check("frame cannot start: the short screen is shown, with the document", await blocked.evaluate(() => { const r = window.host.element.shadowRoot; return !r.getElementById("note").hidden && r.getElementById("doc").textContent.includes("16 IEDs"); }));
    // the user asks for the full screen again, and this time the frame can start
    blocked.removeAllListeners("request"); blocked.on("request", (r) => r.continue());
    await blocked.evaluate(() => window.host.element.shadowRoot.getElementById("again").click());
    await blocked.waitForFunction(() => { const r = window.host.element.shadowRoot; return r.querySelector("iframe") && !r.getElementById("formula") && r.getElementById("note").hidden; });
    const late = await (await blocked.evaluateHandle(() => window.host.element.shadowRoot.querySelector("iframe"))).contentFrame();
    await late.waitForFunction(() => window.logicTestStarted && document.getElementById("scdName").textContent.includes("(open in the editor)"));
    check("frame cannot start: the full screen can be tried again", true);
  } finally {
    await browser.close(); server.close(); fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(ok ? "ALL OK" : "PROBLEMS FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
