"use strict";
// Test set source: StationScout. The test report is copied in StationScout with
// "Export test report > Copy to clipboard". It reaches this tool in one of two ways:
// pasted into Excel and saved as .xlsx, or pasted straight into the page.
Verify.register({
  side: "testset", id: "stationscout", name: "StationScout (test report)", accept: ".xlsx", paste: true,
  video: "signal:test-report", videoText: "How to export the test report",
  hint: "In StationScout: Export test report, Copy to clipboard. Then paste it here, or paste it into an empty Excel sheet, save it and load the file.",
  async readFile(bytes) { return Verify.readTestRows(await Verify.xlsxRows(bytes)); },
  readPaste(html, text) { return Verify.readTestRows(html ? Verify.htmlRows(html) : Verify.textRows(text)); },
});
