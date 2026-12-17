// Substation Test Toolkit as an OpenSCD plugin.
//
// The editor imports this file as a module, takes the default export and defines it as a custom element under
// a tag of its own choice. So this file never defines an element itself.
// The editor sets `doc` (the open document) and `docVersion` (it changes with every edit). Some editors set
// `editCount` in place of `docVersion`, and some set `docName`. Nothing else is needed.
//
// The plugin shows the website itself, in a frame: the Logic test with the gate editor, and the Signal test.
// So the plugin can do all that the website can, and there is one copy of each screen.
// The plugin gives the page the document that is open in the editor, as text. The page uses it as its SCD file.
// The text is made once for each version of the document. An editor can change the content of the document
// and keep the same object, so the version decides, not the object.
// The page gets a copy only. The plugin never changes the document and sends no edit.
//
// Where the frame does not start (an editor that allows no frames, or no connection to the site), the plugin
// shows the short screen of ./compact.js. The address of this file with ?screen=compact shows it at once.
import { CompactScreen } from "./compact.js";

const HERE = new URL(import.meta.url);
const PAGE = new URL("../index.html", HERE);
PAGE.searchParams.set("embed", "1");
const COMPACT = HERE.searchParams.get("screen") === "compact";
const WAIT = 10000;                      // how long the page in the frame has to start, in milliseconds
const PROPS = ["doc", "docVersion", "editCount", "docName"];

const CSS = `
:host{display:block}
iframe{display:block;width:100%;border:0;background:#0A0E1A}
.note{margin:0;padding:8px 14px;background:#0A0E1A;color:#FBBF24;font:13px/1.4 "Segoe UI",system-ui,sans-serif}
.note button{margin-left:10px;background:#24304F;color:#FFFFFF;border:0;border-radius:6px;padding:5px 10px;font:inherit;font-weight:600;cursor:pointer}
[hidden]{display:none!important}
`;

export default class SubstationTestToolkitPlugin extends HTMLElement {
  #root; #box; #doc = null; #docVersion; #editCount; #docName = "";
  #frame = null; #ready = false; #timer = 0; #queued = false; #compact = null;
  #text = { doc: undefined, version: undefined, value: null }; #sent = null;
  #onMessage = (e) => this.#message(e); #onResize = () => this.#size(); #watch = null; #sendTimer = 0;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: "open" });
    this.#root.innerHTML = `<style>${CSS}</style><p class="note" id="note" hidden><span id="noteText"></span><button id="again">Try the full screen again</button></p><div id="box"></div>`;
    this.#box = this.#root.getElementById("box");
    this.#root.getElementById("again").addEventListener("click", () => this.#showFrame());
  }
  connectedCallback() {
    // an editor can set a property before it defines the element: such a value sits on the object itself
    for (const name of PROPS) {
      if (Object.prototype.hasOwnProperty.call(this, name)) { const v = this[name]; delete this[name]; this[name] = v; }
    }
    if (this.#compact) return this.#compact.start();
    if (COMPACT) return this.#showCompact();
    this.#showFrame();
  }
  #showFrame() {
    if (this.#compact) { this.#compact.stop(); this.#compact = null; this.#box.className = ""; this.#box.innerHTML = ""; }
    this.#root.getElementById("note").hidden = true;
    window.addEventListener("message", this.#onMessage);
    window.addEventListener("resize", this.#onResize);
    // a frame that is put back into the page loads again: it then says "ready" again and gets the document again
    this.#ready = false; this.#sent = null;
    if (!this.#frame) {
      const f = document.createElement("iframe");
      f.title = "Substation Test Toolkit"; f.allow = "clipboard-write"; f.src = PAGE.href;
      this.#frame = f; this.#box.appendChild(f);
    }
    this.#size();
    requestAnimationFrame(() => this.#size());
    // the room for the frame changes when the editor lays out its own parts, or shows the tab later
    if (!this.#watch && typeof ResizeObserver === "function") this.#watch = new ResizeObserver(() => this.#size());
    if (this.#watch) { this.#watch.disconnect(); this.#watch.observe(this); this.#watch.observe(document.documentElement); }
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => { if (!this.#ready) this.#showCompact("The full screen did not load here. This is the short screen of the Logic test."); }, WAIT);
  }
  disconnectedCallback() {
    clearTimeout(this.#timer); clearTimeout(this.#sendTimer);
    if (this.#watch) this.#watch.disconnect();
    window.removeEventListener("message", this.#onMessage);
    window.removeEventListener("resize", this.#onResize);
    if (this.#compact) this.#compact.stop();
  }

  // ------------------------------------------------------------ what the editor sets
  get doc() { return this.#doc; }
  set doc(v) { this.#doc = v || null; this.#changed(); }
  get docVersion() { return this.#docVersion; }
  set docVersion(v) { this.#docVersion = v; this.#changed(); }
  get editCount() { return this.#editCount; }
  set editCount(v) { this.#editCount = v; this.#changed(); }
  get docName() { return this.#docName; }
  set docName(v) { this.#docName = v ? String(v) : ""; this.#changed(); }

  // The editor sets several properties in a row: they are passed on once, after the last one.
  #changed() {
    if (this.#compact) { for (const name of PROPS) this.#compact[name] = this[name]; return; }
    if (this.#queued) return;
    this.#queued = true;
    // a short wait: a run of edits in the editor makes one text of the document, not one for each edit
    this.#sendTimer = setTimeout(() => { this.#queued = false; this.#send(); }, 200);
  }
  // One text for the version of the document. Editors that count edits in editCount are covered too.
  #version() { return String(this.#docVersion) + "|" + String(this.#editCount); }

  // ------------------------------------------------------------ the website in a frame
  #message(e) {
    if (!this.#frame || e.source !== this.#frame.contentWindow || e.origin !== PAGE.origin || !e.data || e.data.type !== "stt-ready") return;
    this.#ready = true; this.#sent = null;
    clearTimeout(this.#timer); clearTimeout(this.#sendTimer); this.#queued = false;
    this.#send();
  }
  // Gives the page the open document as text. The text is made once for each version, and sent once.
  #send() {
    if (!this.#ready || !this.#frame || !this.#frame.contentWindow) return;
    const version = this.#version(), doc = this.#doc;
    if (this.#sent && this.#sent.doc === doc && this.#sent.version === version && this.#sent.name === this.#docName) return;
    if (this.#text.doc !== doc || this.#text.version !== version) {
      let value = null, error = false;
      try { value = doc && doc.documentElement ? new XMLSerializer().serializeToString(doc) : null; } catch (e) { value = null; error = true; }
      this.#text = { doc, version, value, error };
    }
    this.#sent = { doc, version, name: this.#docName };
    this.#frame.contentWindow.postMessage({ type: "stt-doc", text: this.#text.value, name: this.#docName, error: this.#text.error === true }, PAGE.origin);
  }
  // The frame takes the room from its top edge to the bottom of the window.
  #size() {
    if (!this.#frame) return;
    const top = this.#frame.getBoundingClientRect().top;
    this.#frame.style.height = Math.max(560, Math.round(window.innerHeight - Math.max(0, top) - 4)) + "px";
  }

  // ------------------------------------------------------------ the short screen
  #showCompact(note) {
    if (this.#compact) return;
    clearTimeout(this.#timer); clearTimeout(this.#sendTimer); this.#queued = false;
    if (this.#watch) this.#watch.disconnect();
    window.removeEventListener("message", this.#onMessage);
    window.removeEventListener("resize", this.#onResize);
    if (this.#frame) { this.#frame.remove(); this.#frame = null; }
    this.#root.getElementById("note").hidden = !note;
    this.#root.getElementById("noteText").textContent = note || "";
    this.#compact = new CompactScreen(this.#box);
    for (const name of PROPS) this.#compact[name] = this[name];
    this.#compact.start();
  }
}
