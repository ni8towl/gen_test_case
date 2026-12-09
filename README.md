# Interlocking Test Generator

Turn the logic of an interlocking scheme into a complete test plan.

You draw the logic once as a function block diagram (IEC 61131-3). The tool reads it, lists every combination of the inputs, and writes a JSON test plan. For six inputs that is 64 combinations, built in a few seconds.

## What you need

1. The logic as a PLCopen XML file, for example an export from CODESYS. You can also type the logic by hand.
2. The SCD file of the substation.

No Python, no Excel file.

## Use it online

Open https://ni8towl.github.io/gen_test_case/ in a browser. Nothing is installed. The logic runs inside your browser, so your files are not uploaded.

## Install on Windows

1. Open the Releases page of this repository.
2. Download `InterlockingTestGenerator_Setup`.
3. Run it. Windows may show an "unknown publisher" warning because the installer is not signed. Choose "More info", then "Run anyway".
4. Start "Interlocking Test Generator" from the Start menu.

## Use

1. **Logic.** Choose the PLCopen XML file. The tool draws the logic and shows the formula.
2. **Signals.** Check the IEC 61850 address of each input and of the output. If you wrote the addresses in the documentation field of each variable in CODESYS, they are already filled in. For switchgear tests, type the command signal.
3. **Substation file.** Choose the SCD file. The tool checks that every signal exists in it.
4. **Generate.** The JSON test plan is saved in `Documents\Interlocking Tests`.

In the web version, steps 1 and 2 are one page: the signals are tiles on the logic diagram, and you can draw or change the logic there. With the SCD file loaded, it checks each address down to the data object and data attribute.

Example files are in `examples`.

## Limits

- Up to 10 inputs. The plan doubles with every input (10 inputs give 1,024 combinations).
- Blocks read from a file: AND, OR, XOR and negated inputs. The web version also has a diagram editor with AND, OR, XOR, NAND, NOR, XNOR and NOT. No timers or latches.
- One output for each test plan.
- The JSON format was tested by import into StationScout 3.00.

## How it relates to IEC 61850

IEC TR 61850-90-30 lets a specification carry the behaviour of a function as IEC 61131 logic, with the logic variables bound to IEC 61850 data. This tool shows what that makes possible: tests built from the logic itself. It reads the PLCopen XML file and the SCD file. It does not read the 90-30 elements of an SCL file.

## For developers

- `engine.py` holds the logic. It uses only the Python standard library.
- `app.py` is the Windows window (CustomTkinter). `web` is the web page; it runs the same `engine.py` in the browser with Pyodide. `core.py` connects them.
- `python tests/check.py` rebuilds 49 reference test plans and compares them byte for byte.
- `pyinstaller packaging/app.spec` builds the program. `packaging/installer.iss` builds the installer (Inno Setup).

## Licence

Apache License 2.0. See `LICENSE`.
