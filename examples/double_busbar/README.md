# Double busbar example

One logic file and three station files for the Logic test. Everything in them is made up: the station, the bays, the maker, the types and the addresses. Do not use them for a real station.

| File | What it is |
|---|---|
| `double_busbar_logic.xml` | The logic, in the XML format of IEC 61131-10. Two blocks: `QB1_Interlocking` and `QB2_Interlocking`. |
| `double_busbar_0_start.ssd` | The station with the interlocking in feeder Q01 only. Start here to save the function as a template and place it in Q02. |
| `double_busbar_1_specified.ssd` | The station with the interlocking in both feeders: four rules. There is no IED yet, so no signal has an address. |
| `double_busbar_2_in_IEDs.scd` | The same station. Each function is now placed in the IEDs, so every signal has an address. |

The logic file holds two blocks, `QB1_Interlocking` and `QB2_Interlocking`. A logic editor that opens one block at a time can load the other one. Check the names of the outputs after the import: `QB1_EnaOpn` and `QB1_EnaCls` belong to `QB1_Interlocking`, `QB2_EnaOpn` and `QB2_EnaCls` to `QB2_Interlocking`.

## The station

Station DEMO, voltage level E1 (110 kV), two busbars.

- **Q01 and Q02, feeders.** Busbar disconnectors QB1 and QB2, circuit breaker QA1, line disconnector QB9, earthing switches QC1 (between the busbar disconnectors and the breaker) and QC9 (line side).
- **Q09, bus coupler.** Breaker QA1, disconnectors QB1 and QB2, and the busbar earthing switches QC11 (busbar 1) and QC21 (busbar 2).

The third station file has one bay controller for each bay: `E1Q01BCU`, `E1Q02BCU` and `E1Q09BCU`, each with the logical device `CTRL`.

## The rule

QB1 of a feeder may open or close when:

1. the bay earthing switch QC1 is open, and
2. the earthing switch of busbar 1 (QC11) is open, and
3. one of these is true:
   - the breaker QA1 and the other busbar disconnector QB2 are both open, or
   - QB2 is closed, and the bus coupler is closed (its breaker and both its disconnectors).

The rule of QB2 is the mirror of it, with QC21 and QB1. The same result goes to EnaOpn and EnaCls. A position is a number: 0 in between, 1 open, 2 closed, 3 bad. The logic compares each position with 1, and the result is true when the switch is open. In the coupler, the logical nodes have the prefix BC, for example `BCQA1CSWI1`.

This is a teaching example, not a complete interlocking scheme. It does not look at the earthing switch of the other busbar, or at the quality of the signals. A switch that is not open counts as closed here, also when it is in an intermediate position. A real scheme must not do that. The file also does not show how the positions of the coupler reach the feeder controllers, for example by GOOSE.

## The application

All three station files hold one application, `FeederInterlocking`, on the voltage level E1. It is written in the namespace of IEC 61850-6-100, as IEC TR 61850-7-6 describes. It has one role, `Feeder`, with one content for each feeder that has the interlocking. Each content names the function of its feeder, and lists the positions it reads and the releases it gives. The Logic test does not read the application.

## Save the function and the application as templates

You need a function modelling tool that can save an FSD (one function) and an ASD (one application), such as S.E.T.

1. Open `double_busbar_0_start.ssd`.
2. Save the function Interlocking of Q01 as an FSD. Then place that FSD in Q02. The rules, the logical nodes and the signals in Q02 are then the same as in `double_busbar_1_specified.ssd`. The identifiers (uuid) differ, because each placed function gets new ones. The tool can also add notes of its own, such as the name of the FSD file.
3. Save the application as an ASD from the starting file. It then holds one feeder as the template, and the role allows many. With both feeders, the ASD would hold the same function twice.

Placing the FSD adds the function to the station, not to the application. In `double_busbar_1_specified.ssd`, the application names both feeders.

## Try it

1. Import `double_busbar_logic.xml` with "Import FBD file".
2. Import `double_busbar_1_specified.ssd` with "Import SCD file". The tool lists four functions, and none is ready to test. It lists each rule as a function, so each feeder has two. Choose one to see which logical nodes have no IED yet.
3. Import `double_busbar_2_in_IEDs.scd`. All four functions are ready. Two logic blocks serve four functions.
4. Choose a function, or tick them all and choose "Plan the ticked functions".

A full plan has 129 steps for one function, and 516 for all four. Smart reduction needs 9 for one function, and 36 for all four. The plan of the ticked functions uses the choice you made on the Generate page.

In an OpenSCD editor, open the station file in the editor instead of importing it. An editor with an older SCL schema can say that the attribute `uuid` is not allowed. The attribute belongs to the newer schema, 2007C5, and the file still opens.

The station part places the logical nodes of the bus coupler inside the function of each feeder. That is a simple way to bind data of another bay.

The files are made by `tests/make_double_busbar.py`. Change that script, not the files.
