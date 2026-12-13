"use strict";
// The panel "Suggest an idea or report a bug". It only builds a link to the matching form on GitHub, with the
// text already filled in. The page itself sends nothing and holds no key: the user sends the form on GitHub.
(() => {
  const el = (id) => document.getElementById(id), FORMS = "https://github.com/ni8towl/gen_test_case/issues/new";
  const KINDS = {
    bug: { form: "bug_report.yml", prefix: "Bug: ", field: "what", label: "Title", words: "A few words", title: "A short title", text: "What did you do, and what did the tool do?" },
    idea: { form: "idea.yml", prefix: "Idea: ", field: "idea", label: "Title", words: "A few words", title: "A short title", text: "What would help you?" },
    hmi: { form: "hmi_example.yml", prefix: "HMI example: ", field: "export", label: "HMI name and version", words: "Export function or menu you used", title: "For example zenon 10", text: "For example the Export CEL function" },
  };
  const F = { kind: "idea", part: "Test plan" };
  function draw() {
    const k = KINDS[F.kind], part = F.kind === "hmi" ? "Signal verification" : F.part;      // an HMI example always belongs to the signal verification
    document.querySelectorAll("#fbKind button").forEach((b) => { b.classList.toggle("a", b.dataset.k === F.kind); b.setAttribute("aria-pressed", b.dataset.k === F.kind); });
    document.querySelectorAll("#fbPart button").forEach((b) => { b.classList.toggle("a", b.dataset.p === part); b.setAttribute("aria-pressed", b.dataset.p === part); b.disabled = F.kind === "hmi" && b.dataset.p !== part; });
    el("fbTl").textContent = k.label; el("fbXl").textContent = k.words;
    el("fbTitle").placeholder = k.title; el("fbText").placeholder = k.text; el("fbHmi").hidden = F.kind !== "hmi";
    const title = el("fbTitle").value.trim(), text = el("fbText").value.trim(), q = new URLSearchParams({ template: k.form });
    if (title) q.set("title", k.prefix + title);
    if (F.kind === "hmi") { if (title) q.set("hmi", title); if (text) q.set(k.field, text.replace(/\s+/g, " ")); }
    else { q.set("part", part); if (text) q.set(k.field, text); }
    el("fbGo").href = FORMS + "?" + q.toString();
  }
  function open(show) {
    el("fb").hidden = !show;
    if (show) { F.part = document.body.classList.contains("verify") ? "Signal verification" : "Test plan"; draw(); el("fbX").focus(); }
    else el("fbBtn").focus();
  }
  el("fbBtn").onclick = () => open(true);
  el("fbX").onclick = () => open(false);
  el("fb").onclick = (e) => { if (e.target === el("fb")) open(false); };
  el("fbKind").onclick = (e) => { const b = e.target.closest("button"); if (b) { F.kind = b.dataset.k; draw(); } };
  el("fbPart").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) { F.part = b.dataset.p; draw(); } };
  el("fbTitle").oninput = el("fbText").oninput = draw;
  document.addEventListener("keydown", (e) => {
    if (el("fb").hidden) return;
    if (e.key === "Escape") open(false);
    if (e.key === "Tab") {                                  // keep the keyboard inside the panel while it is open
      const stops = [...el("fb").querySelectorAll("button:not(:disabled), input, textarea, a[href]")], first = stops[0], last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
