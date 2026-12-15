"use strict";
// HMI source: zenon. The file is the output of the "Export CEL" function (the chronological event list).
// The export has no header line and its columns follow the project, so nothing about the layout is fixed here:
// the shared reader for text tables finds the encoding and the separator, and the comparison finds the columns.
Verify.register({
  side: "hmi", id: "zenon", name: "zenon (Export CEL, text file)", accept: ".txt,.csv",
  video: "signal:export-button", videoText: "How to add the export button in zenon",
  hint: "No filter is needed in the HMI. The tool searches the whole list for each tested signal.",
  readFile(bytes, forced = {}) { const { text, encoding } = Verify.decode(bytes, forced.encoding); return { ...Verify.delimited(text, forced.separator), encoding }; },
});
