<?xml version="1.0" encoding="UTF-8"?>
<!-- A made-up station for the tests of the BehaviorDescription reader. No real project, no real device.
     Bay B1 has a function Interlocking with a BehaviorDescription. Its three logical nodes are implemented in IED DEMO1.
     Bay B2 has a function Pending whose logical nodes are specified only: not implemented in an IED yet. -->
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" xmlns:e6="http://www.iec.ch/61850/2019/SCL/6-100" version="2007" revision="B" release="4">
  <Header id="synthetic_behavior"/>
  <Substation name="S1">
    <VoltageLevel name="V1">
      <Bay name="B1">
        <ConductingEquipment name="QB1" type="DIS"><LNode iedName="DEMO1" ldInst="CTRL" lnClass="XSWI" lnInst="1"/></ConductingEquipment>
        <ConductingEquipment name="QB2" type="DIS"><LNode iedName="DEMO1" ldInst="CTRL" lnClass="XSWI" lnInst="2"/></ConductingEquipment>
        <Function name="Interlocking">
          <Private type="eIEC61850-6-100">
            <e6:BehaviorDescription name="BayInterlock" format="IEC 61131" fileReference="logic-1">
              <e6:InputVar varName="QB1_Pos" lnodeUuid="u-xswi1" doName="Pos" daName="stVal" dataName="XSWI1.Pos.stVal"/>
              <e6:InputVar varName="QB2_Pos" lnodeUuid="u-xswi2" doName="Pos" daName="stVal" dataName="XSWI2.Pos.stVal"/>
              <e6:InputVar varName="Spare" lnodeUuid="u-xswi2" doName="Loc" daName="stVal" dataName="XSWI2.Loc.stVal"/>
              <e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/>
            </e6:BehaviorDescription>
          </Private>
          <LNode uuid="u-xswi1" iedName="DEMO1" ldInst="CTRL" lnClass="XSWI" lnInst="1"/>
          <LNode uuid="u-xswi2" iedName="DEMO1" ldInst="CTRL" lnClass="XSWI" lnInst="2"/>
          <LNode uuid="u-cilo1" iedName="DEMO1" ldInst="CTRL" lnClass="CILO" lnInst="1"/>
        </Function>
        <LNode iedName="DEMO1" ldInst="CTRL" lnClass="CILO" lnInst="1"/>
      </Bay>
      <Bay name="B2">
        <Function name="Pending">
          <Private type="eIEC61850-6-100">
            <e6:BehaviorDescription name="PendingInterlock" format="IEC 61131" fileReference="logic-2">
              <e6:InputVar varName="QB1_Pos" lnodeUuid="u-spec1" doName="Pos" daName="stVal" dataName="XSWI1.Pos.stVal"/>
              <e6:InputVar varName="QB2_Pos" lnodeUuid="u-missing" doName="Pos" daName="stVal" dataName="XSWI2.Pos.stVal"/>
              <e6:OutputVar varName="EnaCls" lnodeUuid="u-spec2" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/>
            </e6:BehaviorDescription>
          </Private>
          <LNode uuid="u-spec1" iedName="None" lnClass="XSWI" lnInst="1"/>
          <LNode uuid="u-spec2" lnClass="CILO" lnInst="1"/>
        </Function>
      </Bay>
    </VoltageLevel>
  </Substation>
  <IED name="DEMO1">
    <AccessPoint name="AP1"><Server><Authentication/>
      <LDevice inst="CTRL">
        <LN0 lnClass="LLN0" inst="" lnType="LLN0_T"/>
        <LN lnClass="XSWI" inst="1" lnType="XSWI_T"/>
        <LN lnClass="XSWI" inst="2" lnType="XSWI_T"/>
        <LN lnClass="CILO" inst="1" lnType="CILO_T"/>
      </LDevice>
    </Server></AccessPoint>
  </IED>
  <DataTypeTemplates>
    <LNodeType id="LLN0_T" lnClass="LLN0"><DO name="Beh" type="ENS_T"/></LNodeType>
    <LNodeType id="XSWI_T" lnClass="XSWI"><DO name="Pos" type="DPC_T"/><DO name="Loc" type="SPS_T"/></LNodeType>
    <LNodeType id="CILO_T" lnClass="CILO"><DO name="EnaOpn" type="SPS_T"/><DO name="EnaCls" type="SPS_T"/></LNodeType>
    <DOType id="DPC_T" cdc="DPC"><DA name="stVal" bType="Dbpos" fc="ST"/><DA name="q" bType="Quality" fc="ST"/><DA name="t" bType="Timestamp" fc="ST"/></DOType>
    <DOType id="SPS_T" cdc="SPS"><DA name="stVal" bType="BOOLEAN" fc="ST"/><DA name="q" bType="Quality" fc="ST"/><DA name="t" bType="Timestamp" fc="ST"/></DOType>
    <DOType id="ENS_T" cdc="ENS"><DA name="stVal" bType="Enum" fc="ST"/></DOType>
  </DataTypeTemplates>
</SCL>
