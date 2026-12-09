# Interlocking Test Generator

Turn the logic of an interlocking scheme into a complete test plan.

You draw the logic once as a function block diagram (IEC 61131-3). The tool reads it, lists every combination of the inputs, and writes a JSON test plan. For six inputs that is 64 combinations, built in a few seconds.

## What you need

1. The logic as a PLCopen XML file, for example an export from CODESYS. You can also draw the logic in the tool.
2. The SCD file of the substation.

No Python, no Excel file.

## Open it

Open https://ni8towl.github.io/gen_test_case/ in a browser. Nothing is installed. Everything runs inside your browser, so your files are not uploaded.

## Use

1. **Logic and signals.** Import the PLCopen XML file, or draw the logic with the gates. Each signal is a tile on the diagram. Type its IEC 61850 address in the tile. If you wrote the addresses in the documentation field of each variable in CODESYS, they are already filled in. The command signal is optional.
2. **Substation file.** Load the SCD file. The tool checks each address against it, down to the data object and data attribute, and lists every problem.
3. **Generate.** The JSON test plan is downloaded.

To try it, choose "Load the example". The example files are also in `examples`.

## Limits

- Up to 10 inputs. The plan doubles with every input (10 inputs give 1,024 combinations).
- Blocks read from a file: AND, OR, XOR and negated inputs. The diagram editor also has NAND, NOR, XNOR and NOT. No timers or latches.
- Logic files: the tool reads the PLCopen XML that CODESYS exports (the TC6 2.0 format). It has not been tested with files in the newer IEC 61131-10 format, which PLCopen describes as not compatible with the earlier versions.
- One output for each test plan.
- The JSON format was tested by import into StationScout 3.00.

## How it relates to IEC 61850

IEC TR 61850-90-30 lets a specification carry the behaviour of a function as IEC 61131 logic, with the logic variables bound to IEC 61850 data. This tool shows what that makes possible: tests built from the logic itself. It reads the PLCopen XML file and the SCD file. It does not read the 90-30 elements of an SCL file.

## For developers

- `web/engine.js` holds the logic: the formula, the file readers, the signal check and the test plan. It uses no library.
- `web/app.js` is the page: the diagram editor and the three steps.
- `node tests/check.js` rebuilds 49 reference test plans and compares them byte for byte. It needs `@xmldom/xmldom` to read XML outside a browser.
- `tests/reference` holds the earlier Python form of the same logic. `python tests/check.py` checks it against the same 49 plans.
- `python web/build.py <output folder>` collects the site. The workflow in `.github/workflows` tests and publishes it.

## Licence

Apache License 2.0. See `LICENSE`.
