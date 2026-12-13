# What's new

## Version 2.0

- **Signal verification.** A second function, next to the test plan. Load the test record of the test set and the event list exported from the HMI. The tool compares them and writes a report for every signal and every value: found, found with a different text, another text, or missing. Nobody has to watch the HMI during the signal test.
- The tool works out by itself how the HMI file is laid out (encoding, separator, date order, columns), how far the two clocks are apart, and which HMI variable belongs to each signal. It shows how it read the file, and you can correct every choice.
- The report has a verdict, a panel with one window for each signal and value, filters and a search box. It prints to PDF with a sign-off line, and downloads as Excel or CSV.
- First sources: StationScout for the test record, zenon (Export CEL) for the HMI event list. Each source is one small file, so more can follow.
- The test plan generator is unchanged.

## Version 1.1

- **Smart reduction.** On the Generate page you can pick a short plan instead of every combination. Every input is shown to change the answer on its own, with all other inputs held the same (the MC/DC method). The example drops from 65 steps to 8. "Every combination" stays the default.
- The preview of the steps shows the IEC 61850 address of every signal, and the full address when you point at a column heading.
- Better layout on phones and small screens. The desktop layout is unchanged.
- A "What's new" panel, opened from the version line at the top left.

## Version 1.0

- First web version. Draw or import the logic, check every address against the SCD file, and generate the test plan for StationScout.
