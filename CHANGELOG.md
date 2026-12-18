# What's new

## Version 2.1

- **Logic and signals from a function modelling tool.** "Import FBD file" now also reads the logic file in the XML format of IEC 61131-10, the format S.E.T. exports. The tool then looks in the SCD file for the BehaviorDescription the logic belongs to, in the IEC 61850-6-100 namespace, and pairs them by the names of the variables. Each InputVar and OutputVar is bound to a logical node of the function; once that logical node is implemented in an IED, the tool has the IEC 61850 address of the signal.
- **Where each address came from.** Every signal records its source: typed by the user, read from the CODESYS file, or read from the SCD file. The signal tiles show it, and the test plan keeps it. An address the user typed is never replaced: when the SCD file gives another one, the check of the signals shows both and the user chooses.
- **Top down engineering.** A logical node that is specified for the function but not implemented in an IED yet is named in the check of the signals, with the reason. Inside an editor, the check follows the file as the station is built.
- **OpenSCD plugin.** The whole tool runs in a tab of an OpenSCD editor: the Logic test with the gate editor, and the Signal test. It uses the SCL file open in the editor as its SCD file and follows every change made there. It never changes the file. "Load the example" in the editor brings the example logic and signals only.
- **Several bays, one logic.** When the same logic fits the BehaviorDescription of several functions, the check of the signals lists them and the user chooses the one to test. The tool never guesses.
- **Negation everywhere.** A ring on a block output (NAND, NOR, XNOR) or on an output variable is now read, in both logic formats. Before, the PLCopen reader ignored it.
- **Import SCD file on the first step.** The SCD file can now be loaded next to the logic, in either order. A line under the toolbar says what the file describes: each BehaviorDescription with its input and output variables, or the one whose signals the tiles now use. The SCD file holds the bindings of the variables, not the gates: those come from the logic file or the drawing. Inside an editor the button is hidden, because the file open in the editor is the SCD file.
- **Signals from the SCD file alone.** Without a logic file, the SCD file still gives the signals. A BehaviorDescription with one output and as many inputs as the drawing fills the tiles, input by input in the order of the SCD file the first time; before any gate is drawn, the number of inputs follows it. From then on the variable names decide, never the order: editing the logic, or a logic file and then an edit, keeps each tile on its variable. The line under the toolbar says which variable each tile takes, and asks which BehaviorDescription to use when several fit. A different number of inputs waits, and the line says how many the BehaviorDescription needs. Another SCD file without that function ends the link.
- **Logic files with many blocks.** A project export holds one logic block per function. The tool now lists every block of the file (PLCopen XML or IEC 61131-10) and reads the one chosen; before, it read the first block and ignored the rest without a word. The first block shown is the one that fits a BehaviorDescription of the SCD file, if any. A block that cannot be read says so by name, and the other blocks still work. The short plugin screen has the same list.
- **The example SCD file now carries the function.** The example SCD file is now 20261217_NUCBX1.scd (revision R0.1, with the change in its header history). The original 20240610_NUCBX1.scd stays unchanged, so earlier links keep working. Bay Q01 of the new file has a function Interlocking with the BehaviorDescription QB1Interlocking: six InputVar and one OutputVar, bound to the same IED signals as the example FBD file, and its seven logical nodes placed in their IEDs. The function modelling tool S.E.T. opens it and shows the function as fully implemented. Users who do not use function modelling get the same SCD file as before plus these elements, and the same test plans.
- **One place for the files.** Outside an editor, both files are loaded on the first step, and the example SCD file is offered there next to the example FBD file. The second step shows the file in use and checks the signals; Browse stays only inside an editor, to pick a file other than the editor's.
- **Not in an IED yet.** A signal whose logical node is specified for the function but not placed in an IED has no IEC 61850 address yet. Its tile and the check of the signals now show its data reference in grey (for example XSWI11.Pos.stVal), so the user sees which signal it is.
- **No fitting BehaviorDescription.** When the logic comes from a function modelling tool but the SCD file has no BehaviorDescription that fits it (for example, a different SCD file was chosen), the check of the signals says so, instead of leaving the addresses empty without a reason.
- The logic origin "SCL file reference" is now produced: a logic file that fits a BehaviorDescription of the SCD file is recorded with it.

## Version 2.0, update of 16 December 2026

- **Changed: the first step now follows the logic.** Every test plan starts with one step that puts the inputs in a known state: all switches open, or all inputs off. Until now the expected result of this step was fixed: released for a switchgear plan, off for a single point plan. It is now worked out from the logic, like every other step. Most plans stay the same. A plan changes when the logic blocks with all switches open, or is on with all inputs off: its first step now expects that result. In such a switchgear plan the blocked command moves to the first step, and the command that goes through moves to the first step that is released. One more effect for switchgear logic that blocks with all switches open: smart reduction could refuse it with the message "The output is true for every combination", and now makes the plan.
- **Changed: a switchgear logic that never releases the command is refused.** The tool says: "The output is false for every combination. A switchgear test needs one combination that lets the command go through." This matches the refusal for a logic that never blocks the command.
- **Corrected: SCD files with a prefixed root element, or with another namespace declared before the SCL one.** These files now work where they failed before. The tool found no logical nodes in them and reported every signal as missing. The cause: the tool took the namespace from the first declaration on the root element, not from the root element itself. Not every such file failed. It depended on the names of the prefixes, and on whether the file was read in a browser. The tool now reads the namespace of the root element, so all of them work.
- **Corrected: logical nodes not mapped to an IED.** A logical node in the substation section with the IED name "None" was accepted as if a device named "None" existed. These nodes are now skipped.

## Version 2.0

- **Signal verification.** A second function, next to the Logic test. Load the test record of the test set and the event list exported from the HMI. The tool compares them and writes a report for every signal and every value: found, found with a different text, another text, or missing. Nobody has to watch the HMI during the signal test.
- The tool works out by itself how the HMI file is laid out (encoding, separator, date order, columns), how far the two clocks are apart, and which HMI variable belongs to each signal. It shows how it read the file, and you can correct every choice.
- The report has a verdict, a panel with one window for each signal and value, filters and a search box. It prints to PDF with a sign-off line, and downloads as Excel or CSV.
- First sources: StationScout for the test record, zenon (Export CEL) for the HMI event list. Each source is one small file, so more can follow.
- The test plan generator is unchanged.
- **Download the example files.** The Signal verification page has buttons to save the example test record and the example HMI event list. The HMI file is an example of the zenon 10 Export CEL output that the tool reads.
- **Suggest an idea or report a bug.** One button on every page opens a small panel. It asks what it is (a bug, an idea, an HMI example) and which part of the tool, then opens the matching form on GitHub with the text filled in. The page itself sends nothing.
- **Share an HMI example.** A new form on GitHub for the two files of one test run: the HMI event list and the matching test record. Both are needed to check a new HMI.
- A library of HMI examples in `examples/signal_verification`, one folder for each HMI. An HMI is added to the tool only after its pair of files gives the right report in the tests.
- **New name.** The Interlocking Test Generator is now the Substation Test Toolkit. It tests any logic, and it now checks signals too.
- **Demo video links.** The page opens the video that matches the tab you are in. Links beside the steps jump to the right chapter.

## Version 1.1

- **Smart reduction.** On the Generate page you can pick a short plan instead of every combination. Every input is shown to change the answer on its own, with all other inputs held the same (the MC/DC method). The example drops from 65 steps to 8. "Every combination" stays the default.
- The preview of the steps shows the IEC 61850 address of every signal, and the full address when you point at a column heading.
- Better layout on phones and small screens. The desktop layout is unchanged.
- A "What's new" panel, opened from the version line at the top left.

## Version 1.0

- First web version. Draw or import the logic, check every address against the SCD file, and generate the test plan for StationScout.
