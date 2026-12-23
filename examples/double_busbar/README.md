# Double busbar example

One logic file and two SCD files for the Logic test. Everything in them is made up: the station, the bays, the maker, the types and the addresses. Do not use them for a real station.

| File | What it is |
|---|---|
| `double_busbar_logic.xml` | The logic, in the XML format of IEC 61131-10. Two blocks: `QB1_Interlocking` and `QB2_Interlocking`. |
| `double_busbar_1_specified.scd` | The station with its four functions specified. There is no IED yet, so no signal has an address. |
| `double_busbar_2_in_IEDs.scd` | The same station. Each function is now placed in the IEDs, so every signal has an address. |

## The station

Station DEMO, voltage level E1 (110 kV), two busbars.

- **Q01 and Q02, feeders.** Busbar disconnectors QB1 and QB2, circuit breaker QA1, line disconnector QB9, earthing switches QC1 (between the busbar disconnectors and the breaker) and QC9 (line side).
- **Q09, bus coupler.** Breaker QA1, disconnectors QB1 and QB2, and the busbar earthing switches QC11 (busbar 1) and QC21 (busbar 2).

The second SCD file has one bay controller for each bay: `E1Q01BCU`, `E1Q02BCU` and `E1Q09BCU`, each with the logical device `CTRL`.

## The rule

QB1 of a feeder may open or close when:

1. the bay earthing switch QC1 is open, and
2. the earthing switch of busbar 1 (QC11) is open, and
3. one of these is true:
   - the breaker QA1 and the other busbar disconnector QB2 are both open, or
   - QB2 is closed, and the bus coupler is closed (its breaker and both its disconnectors).

The rule of QB2 is the mirror of it, with QC21 and QB1. The same result goes to EnaOpn and EnaCls. In the logic, a position is true when the switch is open. In the coupler, the logical nodes have the prefix BC, for example `BCQA1CSWI1`.

This is a teaching example, not a complete interlocking scheme. It does not look at the earthing switch of the other busbar, or at the quality of the signals. A switch that is not open counts as closed here, also when it is in an intermediate position. A real scheme must not do that. The file also does not show how the positions of the coupler reach the feeder controllers, for example by GOOSE.

## Try it

1. Import `double_busbar_logic.xml` with "Import FBD file".
2. Import `double_busbar_1_specified.scd` with "Import SCD file". The tool lists four functions, and none is ready to test. Choose one to see which logical nodes have no IED yet.
3. Import `double_busbar_2_in_IEDs.scd`. All four functions are ready. Two logic blocks serve four functions.
4. Choose a function, or tick them all and choose "Plan the ticked functions".

A full plan has 129 steps for one function, and 516 for all four. Smart reduction needs 9 for one function, and 36 for all four. The plan of the ticked functions uses the choice you made on the Generate page.

In an OpenSCD editor, open the SCD file in the editor instead of importing it. An editor with an older SCL schema can say that the attribute `uuid` is not allowed. The attribute belongs to the newer schema, 2007C5, and the file still opens.

The station part places the logical nodes of the bus coupler inside the function of each feeder. That is a simple way to bind data of another bay.

The files are made by `tests/make_double_busbar.py`. Change that script, not the files.
