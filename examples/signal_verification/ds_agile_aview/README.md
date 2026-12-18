# DS Agile aView example

- `hmi_event_list_ds_agile_aview.xls`: the Historian Events of DS Agile aView for the test time, exported as an Excel file (.xls, the old Excel format). A few title lines, a heading line, one line for each event, newest first. The tool reads the .xls file as it is; a copy saved as .csv works too.
- `test_record_stationscout.xlsx`: the StationScout test report of the same test run, copied with "Export test report, Copy to clipboard" and pasted into Excel.

The test: 18 signals of one bay and one protection relay, 54 test steps.
- Seven switch positions (double point), each set to Open, Intermediate, Bad state and Closed.
- Four LED signals (single point), each set to True and False.
- Seven measured values (floating point): three phase currents, the frequency and three voltages.

What the tool reports for this pair: 47 of 54 steps found, 15 of them with another spelling, and 7 steps with another text.
- aView writes "BAD STATE" in capital letters (7 steps), and ON and OFF for True and False (8 steps). The value is the same, so the steps count as found, with the spelling noted.
- aView writes "Jammed Mode" for Intermediate (7 steps). The tool reports this as another text, because it cannot know that both name the same state.
- aView writes measured values with a state word and a unit, for example "NORM [400.00 kV]". The tool reads the number in it, so all measured values are found.
- The HMI times are 1 hour later than the test set times: aView writes local time (UTC+1), the test report UTC.

The station and project names in both files are replaced.
