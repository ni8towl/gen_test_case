"use strict";
// HMI source: DS Agile aView. The file is the export of the Historian Events or the Real Time Events: an old Excel
// file (.xls) with a few title lines, a heading line and one line for each event, newest first. Both exports have the
// same columns; the title of the Real Time one is "Notification Events". Saved again as .csv or .txt in Excel, the
// file is read as a text table. Nothing about the columns is fixed here: the comparison finds them from the content.
// The example export has measured values with a state word and a unit ("NORM [400.00 kV]") and binary states as ON
// and OFF. The comparison reads both as the values the test set sent. ON and OFF are texts of that HMI project, not
// fixed words of aView: another project can use other words, and the report can then show those as another text.
Verify.register({
  side: "hmi", id: "ds_agile_aview", name: "DS Agile aView (Historian or Real Time Events, .xls)", accept: ".xls,.csv,.txt",
  hint: "Export the Historian Events or the Real Time Events of the test time as an Excel file. aView gives the Real Time file the title \"Notification Events\". No filter is needed. The tool searches the whole list for each tested signal.",
  readFile(bytes, forced = {}) {
    if (bytes.length >= 8 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
      const rows = Verify.xlsRows(bytes), width = Math.max(0, ...rows.map((r) => r.length));
      for (const r of rows) while (r.length < width) r.push("");
      return { rows: rows.filter((r) => r.some((c) => String(c).trim() !== "")), separator: "none", width, encoding: "Excel 97-2003 workbook", excel: true };
    }
    const { text, encoding } = Verify.decode(bytes, forced.encoding);
    return { ...Verify.delimited(text, forced.separator), encoding };
  },
});
