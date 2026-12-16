// Substation Test Toolkit. The page of the Logic test moved to main.js, an ES module that index.html loads itself.
// This file keeps the old name for one case: a browser shows a copy of index.html that it saved before the move.
// That copy still asks for app.js, so app.js starts main.js for it. If main.js cannot start, the page says so.
(function () {
  "use strict";
  function tell() {
    if (window.logicTestStarted || window.logicTestReloading || document.getElementById("staleNote")) return;
    var n = document.createElement("div");
    n.id = "staleNote"; n.setAttribute("role", "alert");
    n.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:1000;background:#7F1D1D;color:#fff;padding:12px 16px;font:600 14px/1.4 Segoe UI,Arial,sans-serif;text-align:center";
    n.textContent = "The tool was updated and this page could not start the Logic test. Reload the page. If this message stays, press Ctrl+F5.";
    (document.body || document.documentElement).appendChild(n);
  }
  // then(tell, tell): main.js failed to load or stopped with an error, or it ran and did not reach its end
  import("./main.js").then(tell, tell);
})();
