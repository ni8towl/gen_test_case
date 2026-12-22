# DS Agile aView example

- `hmi_event_list_ds_agile_aview.xls`: the Historian Events of DS Agile aView for the test time, exported as an Excel file (.xls, the old Excel format). A few title lines, a heading line, one line for each event, newest first. The tool reads the .xls file as it is; a copy saved as .csv works too.
- `test_record_stationscout.xlsx`: the StationScout test report of the same test run, copied with "Export test report, Copy to clipboard" and pasted into Excel.

The test: 18 signals of one bay and one protection relay, 54 test steps.
- Seven switch positions (double point), each set to Open, Intermediate, Bad state and Closed.
- Four LED signals (single point), each set to True and False.
- Seven measured values (floating point): three phase currents, the frequency and three voltages.

What the tool reports for this pair: 47 of 54 steps found, 33 of them written differently, and 7 steps with another text.
- This project writes "BAD STATE" in capital letters (7 steps), and ON and OFF for True and False (8 steps). The value is the same, so the steps count as found, with the spelling noted.
- This export shows measured values with a state word and the unit in brackets, for example "NORM [400.00 kV]" (18 steps). The tool reads the number, so the steps count as found, and it names each state word: NORM 17 times, and LIML once, when the frequency was 0.
- This project writes "Jammed Mode" for Intermediate (7 steps). The tool reports this as another text, because it cannot know that both name the same state.
- The HMI times are 1 hour later than the test set times: aView writes local time (UTC+1), the test report UTC.

"Jammed Mode" and ON/OFF are not fixed words of aView. They are texts of this project, set in the System Configuration Editor (SCE) of the HMI, so another project can show other words. If the HMI shows exactly the words of the test set (Intermediate, True, False), these 15 steps are found with no difference noted. The notes on "BAD STATE" and on the state words of the measured values stay. If a project uses other words for True and False than ON and OFF, the tool can report them as another text.

The tool also reads the Real Time Events export. It has the same columns as the Historian Events export, and its title line says "Notification Events". This was checked with one export of each kind for the same time: the events were identical. This example holds the Historian Events only.

Only the first sheet of an .xls file is read.

The station and project names in both files are replaced.
