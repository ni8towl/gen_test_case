# zenon example

- `hmi_event_list_zenon.txt`: the output of the Export CEL function of zenon 10, as written by default into the project folder. UTF-16, semicolon separated, no heading line, one line for each event. Use it as a reference for your own zenon export. It is an example, not a template: your project may write other columns.
- `test_record_stationscout.xlsx`: the StationScout test report of the same test run, copied with "Export test report, Copy to clipboard" and pasted into Excel.

The test: four switches of one bay (QA1, QB1, QB2, QC9), each set to Closed, Open, Intermediate, Bad state and Closed again. 20 test steps.

What the tool reports for this pair: 16 steps found, 4 missing (the event list has no entry for Intermediate), and the HMI text "Open " with a space at the end. The HMI times are about 59.5 s later than the test set times.

Device and computer names in both files are replaced.
