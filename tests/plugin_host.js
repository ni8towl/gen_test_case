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
    const saved = async (name) => {                    // the file as Chrome wrote it to the downloads folder
      for (let i = 0; i < 100; i++) { const p = path.join(downloads, name); if (fs.existsSync(p)) { const t = fs.readFileSync(p, "utf8"); fs.unlinkSync(p); return t; } await new Promise((r) => setTimeout(r, 50)); }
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
    await page.goto(base + "/host/index.html");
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

    await page.evaluate(() => window.host.openAddress("../examples/20240610_NUCBX1.scd"));
    await page.waitForFunction(() => window.host.element.shadowRoot.getElementById("doc").textContent.includes("mapped logical nodes"));
    const docBefore = await page.evaluate(() => window.host.text());
    check("document open: read", /16 IEDs, \d+ mapped logical nodes/.test(await text("doc")), await text("doc"));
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
  } finally {
    await browser.close(); server.close(); fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(ok ? "ALL OK" : "PROBLEMS FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
