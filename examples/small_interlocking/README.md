# Small interlocking example

A small station to make your first interlocking function in S.E.T. (https://septkit.github.io). Everything in it is made up. Do not use it for a real station.

| File | What it is |
|---|---|
| `small_0_start.ssd` | The starting file: station DEMO, voltage level E1 (110 kV), one feeder, Q01. It has no function yet. It brings the two types you need, `Switch_position` and `Interlocking_release`. |
| `QB1_Interlocking.xml` | The finished logic, in the XML format of IEC 61131-10, to compare with your own. |

## The rule

The disconnector QB1 may open or close only when the breaker QA1 is open and the earthing switch QC1 is open.

A position is a number: 0 in between, 1 open, 2 closed, 3 bad. The logic compares each position with 1.

## Make it yourself in S.E.T.

1. Open `small_0_start.ssd`. Go to Specification, Structure.
2. Right click the feeder Q01 and add a Function. Name it `Interlocking`.
3. Right click the function and add three LNodes: `Switch_position` with the prefix `QA1`, `Switch_position` with the prefix `QC1`, and `Interlocking_release` with the prefix `QB1`.
4. Right click the function and add a Behavior Description. Name it `QB1_Interlocking`.
5. Open the Behavior Description and add the signals, with these names:

| | Name | Logical node | Data |
|---|---|---|---|
| Input | `QA1_Pos` | `QA1CSWI1` | `Pos.stVal` |
| Input | `QC1_Pos` | `QC1CSWI1` | `Pos.stVal` |
| Output | `QB1_EnaOpn` | `QB1CILO1` | `EnaOpn.stVal` |
| Output | `QB1_EnaCls` | `QB1CILO1` | `EnaCls.stVal` |

6. Open the Logic Editor. Compare each position with the constant 1 (EQ), and connect both results to an AND. Connect the AND to both outputs. You can also import `QB1_Interlocking.xml`.
7. Start the simulation. Set both inputs to 1: QB1 is released. Set `QA1_Pos` to 2: QB1 is blocked.

This is a teaching example, not a complete interlocking scheme. The larger example is in `examples/double_busbar`.
