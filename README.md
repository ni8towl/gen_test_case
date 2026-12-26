# Substation Test Toolkit

A free web tool with two functions for substation testing. **Logic test** turns a logic diagram, for example an interlocking scheme, into a complete test plan. **Signal test** compares what a test set sent with what the HMI recorded, and writes a report.

You draw the logic once as a function block diagram (IEC 61131-3). The tool reads it, lists every combination of the inputs, and writes a JSON test plan. For six inputs that is 64 combinations, built in a few seconds.

The steps for the Logic test come first. The steps for the Signal test are under "Signal verification" below.

## Demo videos

- Logic test: https://youtu.be/vI8tM4j3IEM
- Signal test: https://youtu.be/d6A-V1NscoA
- From an IEC 61850-90-30 specification to a test plan, with the OpenSCD plugin: https://youtu.be/JGQKCvbzDqU
- All videos: https://www.youtube.com/playlist?list=PLLFEwzBpo63Y

The button "Demo video" on the page opens the video for the tab you are in.

## What you need

1. The logic as an XML file: PLCopen XML, for example an export from CODESYS, or IEC 61131-10 XML from a function modelling tool. You can also draw the logic in the tool.
2. The SCD file of the substation.

No Python, no Excel file.

## Open it

Open https://ni8towl.github.io/gen_test_case/ in a browser. Nothing is installed. Everything runs inside your browser, so your files are not uploaded.

## Use

1. **Logic and signals.** Import the logic file (PLCopen XML from CODESYS, or IEC 61131-10 XML from a function modelling tool), or draw the logic with the gates. A logic file that holds many logic blocks shows a list of them; choose the block to test. Import the SCD file here too, in either order. An SCD file from a function modelling tool fills the signal tiles by itself, even before the logic is there. Its functions are listed by voltage level and bay, each marked ready or with what is missing; choose the one to test, or "New logic, not in the SCD file". Each signal is a tile on the diagram. Type its IEC 61850 address in the tile. If you wrote the addresses in the documentation field of each variable in CODESYS, they are already filled in. The command signal is optional.
2. **Substation file.** The tool checks each address against it, down to the data object and data attribute, and lists every problem.
3. **Generate.** Choose how many steps you want, then generate. "Every combination" tests all combinations of the inputs. "Smart reduction" (the MC/DC method) picks the few combinations in which every input is shown to change the answer on its own, with all other inputs held the same. The example drops from 65 steps to 8. The JSON test plan is downloaded.

To try it, choose "Load the example". The example files are also in `examples`. A second, made-up example is in `examples/double_busbar`: two feeders and a bus coupler, one logic file for four functions, and the station file at the start, with all functions specified (.ssd), and with the functions placed in the IEDs (.scd).

## Use it as an OpenSCD plugin

The whole tool also runs inside an OpenSCD editor, as a plugin. Add a plugin by its web address in the editor, and give this address:

`https://ni8towl.github.io/gen_test_case/plugin/index.js`

The plugin shows the same screens as the website, in a tab of the editor: the Logic test with the gate editor, and the Signal test.

- The Logic test uses the SCL file that is open in the editor as its SCD file, so there is no SCD file to load. It follows every change you make in the editor.
- "Load the example" brings the example logic and its signals only. The SCD file stays the one in the editor, so you can build the station there, top down, and watch each signal pass once its logical node is in the SCD file. To try the example SCD file, download it with the link under the diagram and open it in the editor.
- You can still choose Browse to use another SCD file. One button then goes back to the file of the editor.
- If you look at another tab of the editor and come back, the work of the Logic test is still there.
- The JSON test plan is the same file the website makes for the same inputs.

The plugin only reads the open file. It never changes it. Everything runs inside your browser.

Where an editor cannot show the full screen, the plugin shows a short screen of the Logic test in its place: the logic as a file or a formula, the addresses, the signal check and the download. The address `https://ni8towl.github.io/gen_test_case/plugin/index.js?screen=compact` shows the short screen at once.

## Logic and signals from a function modelling tool

A function modelling tool such as S.E.T. describes each function of the station in the SCL file: its logical nodes, and a BehaviorDescription that binds each variable of the logic (InputVar, OutputVar) to the data of one of those logical nodes. The logic itself is a separate file in the XML format of IEC 61131-10.

1. Import that logic file with "Import FBD file".
2. Load the SCD file, or open it in the editor when you use the plugin.
3. The tool finds the BehaviorDescription the logic belongs to, by the names of its variables, and gives every signal its IEC 61850 address. The tiles show "SCD file" as the source.

When the same logic belongs to several functions, for example the same interlocking in several bays, the tool lists them and you choose the one to test. It never guesses.

Every value of the logic is treated as on or off. An input of another type, such as a BYTE bound to a double point switch position, is the position of a switch in a switchgear test: open or closed. Blocks other than AND, OR, XOR, NOT and the comparisons named under "Limits", edge detection, stored values, and outputs with different logic are named, and the logic is refused, so no plan tests something else than the logic says. Several outputs that the logic writes from the same result are all tested.

A logical node that is specified but not implemented in an IED yet has no address. The check of the signals says so, and the address follows once the node is implemented. An address you typed is never replaced: when the SCD file gives another one, the check shows both and you choose.

## Signal verification

When every signal of a substation is tested against the HMI, someone normally watches the HMI and ticks each signal by eye. With this function the check is a comparison of two files, done after the test.

1. **Run the signal test** with the test set. Nobody has to watch the HMI.
2. **Get the two files.** The test record from the test set, and the event list exported from the HMI.
   - StationScout: Export test report, Copy to clipboard. Paste it straight into the page, or paste it into an empty Excel sheet and save it as .xlsx.
   - zenon: the text file written by the Export CEL function. No filter is needed.
   - DS Agile aView: the Historian Events or the Real Time Events, exported as an Excel file (.xls). No filter is needed.
3. **Load both** on the Signal verification page, or drop them on the page. Choose "Show the report".

The report shows, for every signal and every value sent: found, found with a different text (for example a space at the end), another text at that time, or missing. It also gives the difference between the HMI clock and the test set clock, and the HMI events that did not come from a test step.

The tool does not rely on a fixed file layout. It finds the encoding, the separator, the date order and the columns of the HMI file from the content, and it finds the HMI variable of each signal from the order and the timing of the values. The page shows how the file was read. You can change every choice. When the tool is not sure, it says so.

To try it, choose "Load the example". The two example files are in `examples/signal_verification/zenon`, and you can download them from the page. They come from a lab test of four switches.

Limits of the signal verification:

- It compares two files. It does not see the HMI screen.
- Times are compared after the clock difference is removed, so a constant delay of the HMI does not show.
- Tested with real files for switch positions, single points and measured values. Failed steps, and test reports that list several IEDs, are tested with made-up files only.
- The zenon export has no heading line and its columns follow the project. Check "How the HMI file was read" when a result looks wrong.
- A date and a time in two separate columns are not read yet.
- English test reports only. The Excel route needs an .xlsx file.

## Limits

- Up to 10 inputs. With "Every combination", the plan doubles with every input (10 inputs give 1,024 combinations). "Smart reduction" usually needs one step more than the number of inputs, plus the starting step, but it does not try every combination.
- Smart reduction needs every input to change the answer somewhere. If an input never does, the tool says which one, and only "Every combination" is offered.
- Blocks read from a file: AND, OR and XOR, with a negation on any input or output. A NOT block is read from an IEC 61131-10 file only. The diagram editor also has NAND, NOR, XNOR and NOT. No timers or latches.
- Comparisons read from an IEC 61131-10 file: a switch position (a BYTE input) compared with a constant by EQ or NE. The constant is 1 (open) or 2 (closed), also written as `BYTE#1`, `16#1` or `BYTE#16#01`. Any other comparison is refused, and so is a negation in front of the comparison.
- A switch position that is connected directly to a gate is read as "open". Other tools can read it differently: some count every number except 0 as true, so a closed switch (2) is true too. Compare the position with 1, and the meaning does not depend on the tool. An input that is compared in one place and connected directly in another is refused.
- Logic files: the tool reads the PLCopen XML that CODESYS exports (the TC6 2.0 format), and the IEC 61131-10 XML that the Logic Editor of S.E.T. exports. IEC 61131-10 files from other programs have not been tested.
- Several outputs in one test plan only when the logic writes the same result to each of them, such as EnaOpn and EnaCls. Outputs with different logic are not supported yet.
- The JSON format was tested by import into StationScout 3.00.

## How it relates to IEC 61850

IEC TR 61850-90-30 lets a specification carry the behaviour of a function as IEC 61131 logic, with the logic variables bound to IEC 61850 data. This tool shows what that makes possible: tests built from the logic itself. It reads the logic file and the SCD file. From the SCD file it also reads three of the elements that 90-30 describes: BehaviorDescription, InputVar and OutputVar. They give each signal its address. A variable must be bound to a logical node by its UUID (lnodeUuid) and name its data object (doName), and that logical node must be placed in an IED. A variable bound only by a path, or to a SourceRef or ControlRef, gets no address yet. The other 90-30 elements are not read. To make a test plan from the logic is the idea of this tool, not a part of the report.

## For developers

The repository has three parts. `engine` holds the logic of the Logic test. `web` holds the page. `plugin` holds the OpenSCD plugin.

- `engine` is plain JavaScript in ES modules, with JSDoc types. It uses no library, touches no page and keeps no state between calls, so a website and another tool can both import it. `engine/index.js` exports the public functions.
  - `formula.js`: the formula and its truth table.
  - `reduction.js`: smart reduction (MC/DC).
  - `xml.js`: reads XML text. `parse()` takes the DOMParser to use, or uses the global one of the browser.
  - `scl.js`: reads the SCD file and checks each signal address against it.
  - `plcopen.js`: reads the logic file (PLCopen XML, as CODESYS exports it). A file in the IEC 61131-10 format is passed on to `iec61131_10.js`.
  - `iec61131_10.js`: reads the logic file in the XML format of IEC 61131-10 (as S.E.T. exports it).
  - `behavior.js`: reads the BehaviorDescriptions of an SCL file and the address behind each InputVar and OutputVar, and pairs a logic with its BehaviorDescription.
  - `signals.js`: the signal model. Each signal has a role (control, assess, command), the name of its logic variable, an address and the source of that address (manual, codesys, scl). It can hold a second address from another source beside the first.
  - `logic.js`: where the logic came from (drawn, a PLCopen file, or an SCL file).
  - `plan.js`: the neutral test plan. It describes the test with no words of any test set.
  - `exports/stationscout.js`: turns the neutral test plan into the StationScout JSON file. The file format is described at the top of this module. A new output format is one new module in `exports`.
- `plugin/index.js` is the OpenSCD plugin: one module whose default export is a custom element class with a shadow root. It never defines the element itself, because each editor defines it under a tag of its own. It needs only the properties `doc` and `docVersion` from the editor, and sends no edit. It shows the website in a frame (`index.html?embed=1`) and gives the page the open document as text, made once for each version. `web/main.js` takes that text as its SCD file and, inside an editor, keeps the work of the Logic test in the session storage of the browser. `plugin/compact.js` is the short screen, shown where the frame does not start; `plugin/model.js` holds its part that is not the screen. The plugin uses no library.
- `web/main.js` is the page of the Logic test: the diagram editor and the three steps. It is a module and imports the engine.
- `web/app.js` and `web/engine.js` are two small files with the names the page used before the logic became modules. A browser can show a copy of the page that it saved before that change. `app.js` starts `main.js` for such a copy. `engine.js` loads the page again once, and shows a message if the Logic test still cannot start. A short script at the end of `index.html` shows the same kind of message when `main.js` has not started by the time the page has loaded.
- `web/verify/core.js` holds the logic of the signal verification, also with no library. `web/verify/page.js` is its page. Each test set and each HMI is one small file in `web/verify/sources`.
- `web/videos.js` is the only place that holds a video address or a chapter time. A link in the page names the video it wants; a link with no address yet is hidden.
- `python web/build.py <output folder>` collects the site: the files of `web`, a copy of `engine` and of `plugin`, and the `assets` and `examples` folders. Nothing is compiled or bundled. The build adds a version mark, the short commit hash, to the address of every script, style sheet and module import (`main.js?v=...`), so a browser never runs a new page with modules it saved from an older build. The mark is also written into `main.js`: when an older saved page gets a newer `main.js`, the page is loaded again. Add `--preview` for a private try-out build that says so on the page. To run the page on your own computer, collect the site and serve that folder with any web server. The page loads the engine as a module, so it does not open from the `web` folder or by a double click on `index.html`.
- `node tests/check.js` rebuilds 48 reference test plans and compares them byte for byte, and checks that one more case is refused with the right message. It also checks the neutral test plan, the StationScout export, the signal model and the SCD reader. It needs `@xmldom/xmldom` to read XML outside a browser.
- `node tests/behavior.js` checks the reader of the IEC 61131-10 logic file and of the BehaviorDescriptions of an SCL file, with hand made test files.
- `node tests/plugin.js` checks the part of the plugin that has no screen, with the same reference test plans. `node tests/plugin_host.js` checks the plugin in headless Chrome, inside the small test host in `tests/host`: the file made in the plugin must be the same, byte for byte, as the file the website makes. It needs `puppeteer-core` and Chrome. The test host also serves for a try-out by hand: collect the site, copy `tests/host` into it as `host`, serve the folder and open `host/index.html`.
- `node tests/double_busbar.js` checks the double busbar example: the rule, the four functions and their addresses, the application, the parts of the three station files, and the number of steps. It also checks that the logic is read the same as its earlier form without comparisons (`tests/fixtures/double_busbar_logic_direct.xml`). `python tests/make_double_busbar.py` makes its files.
- `node tests/verify.js` checks the signal verification with the example files and with the made-up files in `tests/fixtures`.
- `tests/reference` holds the earlier Python form of the same logic. `python tests/check.py` checks it against the same 48 plans and the same refused case. It is a second, separate form of the plan builder, so the two can be checked against each other. It does not have the corrections of the SCD reader.
- The workflow in `.github/workflows` runs the tests and publishes the site.

## Licence

Apache License 2.0. See `LICENSE`.
