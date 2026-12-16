<?xml version="1.0" encoding="UTF-8"?>
<!-- Made-up file for tests/check.js. Not from a real substation. The root element declares xmlns:xsi before xmlns. -->
<SCL xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B">
  <Header id="synthetic"/>
  <Substation name="S1">
    <VoltageLevel name="V1">
      <Bay name="B1">
        <ConductingEquipment name="QA1" type="CBR">
          <LNode iedName="TESTIED1" ldInst="CTRL" lnClass="XCBR" lnInst="1"/>
          <LNode iedName="TESTIED1" ldInst="CTRL" lnClass="CSWI" lnInst="1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB1" type="DIS">
          <LNode iedName="TESTIED1" ldInst="CTRL" lnClass="XSWI" lnInst="1"/>
          <LNode iedName="TESTIED1" ldInst="CTRL" lnClass="CILO" lnInst="1"/>
        </ConductingEquipment>
      </Bay>
    </VoltageLevel>
  </Substation>
  <IED name="TESTIED1">
    <AccessPoint name="AP1">
      <Server>
        <LDevice inst="CTRL">
          <LN0 lnClass="LLN0" inst="" lnType="T_LLN0"/>
          <LN lnClass="XCBR" inst="1" lnType="T_SWITCH"/>
          <LN lnClass="XSWI" inst="1" lnType="T_SWITCH"/>
          <LN lnClass="CSWI" inst="1" lnType="T_SWITCH"/>
          <LN lnClass="CILO" inst="1" lnType="T_CILO"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <DataTypeTemplates>
    <LNodeType id="T_LLN0" lnClass="LLN0"/>
    <LNodeType id="T_SWITCH" lnClass="XSWI"><DO name="Pos" type="T_POS"/></LNodeType>
    <LNodeType id="T_CILO" lnClass="CILO"><DO name="EnaCls" type="T_SPS"/></LNodeType>
    <DOType id="T_POS" cdc="DPC"><DA name="stVal" bType="Dbpos" fc="ST"/></DOType>
    <DOType id="T_SPS" cdc="SPS"><DA name="stVal" bType="BOOLEAN" fc="ST"/></DOType>
  </DataTypeTemplates>
</SCL>
