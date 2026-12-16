<?xml version="1.0" encoding="UTF-8"?>
<!-- Made-up file for tests/check.js. Not from a real substation. Every element carries a prefix, and another namespace is declared before the one of the file. -->
<scl:SCL xmlns:ext="urn:example:synthetic-extension" xmlns:scl="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B">
  <scl:Header id="synthetic"/>
  <scl:Substation name="S1">
    <scl:VoltageLevel name="V1">
      <scl:Bay name="B1" ext:note="made up">
        <scl:ConductingEquipment name="QA1" type="CBR">
          <scl:LNode iedName="TESTIED1" ldInst="CTRL" lnClass="XCBR" lnInst="1"/>
          <scl:LNode iedName="TESTIED1" ldInst="CTRL" lnClass="CILO" lnInst="1"/>
        </scl:ConductingEquipment>
      </scl:Bay>
    </scl:VoltageLevel>
  </scl:Substation>
  <scl:IED name="TESTIED1">
    <scl:AccessPoint name="AP1">
      <scl:Server>
        <scl:LDevice inst="CTRL">
          <scl:LN0 lnClass="LLN0" inst="" lnType="T_LLN0"/>
          <scl:LN lnClass="XCBR" inst="1" lnType="T_SWITCH"/>
          <scl:LN lnClass="CILO" inst="1" lnType="T_CILO"/>
        </scl:LDevice>
      </scl:Server>
    </scl:AccessPoint>
  </scl:IED>
  <scl:DataTypeTemplates>
    <scl:LNodeType id="T_LLN0" lnClass="LLN0"/>
    <scl:LNodeType id="T_SWITCH" lnClass="XCBR"><scl:DO name="Pos" type="T_POS"/></scl:LNodeType>
    <scl:LNodeType id="T_CILO" lnClass="CILO"><scl:DO name="EnaCls" type="T_SPS"/></scl:LNodeType>
    <scl:DOType id="T_POS" cdc="DPC"><scl:DA name="stVal" bType="Dbpos" fc="ST"/></scl:DOType>
    <scl:DOType id="T_SPS" cdc="SPS"><scl:DA name="stVal" bType="BOOLEAN" fc="ST"/></scl:DOType>
  </scl:DataTypeTemplates>
</scl:SCL>
