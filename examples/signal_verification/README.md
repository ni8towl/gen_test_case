# HMI examples for the signal verification

One folder for each HMI that the tool reads. Each folder holds the two files of one test run, and a short readme:

- the event list exported from the HMI, and
- the matching test report of the test set (StationScout, .xlsx).

Both files are needed. Without the test report the tool has nothing to compare the HMI file with, so the reading of a new HMI cannot be checked.

`expected.json` in each folder holds the result the tool must give for that pair. `node tests/verify.js` checks every folder. An HMI is added to the drop-down of the tool only after its pair of files gives the right report in these tests.

To share files for an HMI that is not here yet, use "Suggest an idea or report a bug" in the tool and choose "An HMI example". Remove station, device and computer names from both files first. Issues and attachments on GitHub are public.

| Folder | HMI | Export used |
|---|---|---|
| `zenon` | zenon 10 | Export CEL function, text file |
| `ds_agile_aview` | DS Agile aView | Historian Events, Excel file (.xls). Real Time Events work too |
