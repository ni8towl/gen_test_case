<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" xmlns:sxy="http://www.iec.ch/61850/2003/SCLcoordinates" xmlns:eIEC61850-6-100="http://www.iec.ch/61850/2019/SCL/6-100" version="2007" revision="C" release="5" eIEC61850-6-100:version="2019" eIEC61850-6-100:revision="C" eIEC61850-6-100:release="1">
  <Header id="Double busbar example" version="1" revision="3" toolID="make_double_busbar.py" nameStructure="IEDName" uuid="7a7a0616-f8c0-52aa-9ed3-a5ed36359dd0"/>
  <Substation name="DEMO" desc="Made-up station for the double busbar example" uuid="64b37fea-f8b3-5d5f-bba3-3081d14c1c6a">
    <VoltageLevel name="E1" desc="Double busbar" nomFreq="50" numPhases="3" uuid="8e8f2eb4-fb5b-560b-b45a-847515a2af0e">
      <Private type="eIEC61850-6-100">
        <eIEC61850-6-100:Application name="FeederInterlocking" desc="Interlocking of the busbar disconnectors in all feeders" uuid="5759a866-77e3-5c20-afa6-afcf5b70fa30">
          <eIEC61850-6-100:FunctionRole name="Feeder" desc="A feeder with two busbar disconnectors" cardinality="1..n" uuid="848bd173-2098-5b92-a52f-2b6fd5e37003">
            <eIEC61850-6-100:FunctionRoleContent roleInst="1">
              <eIEC61850-6-100:FunctionRef function="DEMO/E1/Q01/Interlocking" functionUuid="4cfa4619-17dc-54ea-8b41-6d7a1c048de7">
                <eIEC61850-6-100:SignalRole name="Positions" uuid="78cf4063-b4d7-56db-bb0a-1d727c8f285b">
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QC1CSWI1.Pos.stVal" lnodeUuid="eb53ec34-7cde-5a7d-8aa8-c2cbfffc1278" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QC11CSWI1.Pos.stVal" lnodeUuid="6637fd0c-2029-5c9a-a2c4-ffca839563a9" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QA1CSWI1.Pos.stVal" lnodeUuid="17b47583-ea05-528f-a6bb-521435c12503" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB2CSWI1.Pos.stVal" lnodeUuid="87ebf73a-569a-5471-b505-47d4a8f55841" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQA1CSWI1.Pos.stVal" lnodeUuid="1786125d-fcc4-58c3-b6cd-e9ee45caeb4d" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQB1CSWI1.Pos.stVal" lnodeUuid="05f62dcd-1175-5b47-b266-d2700a54b029" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQB2CSWI1.Pos.stVal" lnodeUuid="811928c2-20d5-5a38-9c6a-a3bbf2616cd4" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QC1CSWI1.Pos.stVal" lnodeUuid="6d1022bf-8122-5410-86fc-7c74363b1a6e" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QC21CSWI1.Pos.stVal" lnodeUuid="6ea6bd9c-1b9c-5284-8ed2-1d201d2ab68b" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QA1CSWI1.Pos.stVal" lnodeUuid="eeb9d9e7-4cdf-5d4c-a030-9c2f15468fb0" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB1CSWI1.Pos.stVal" lnodeUuid="507f0d91-66f7-5e8e-8ee2-91468609087f" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQA1CSWI1.Pos.stVal" lnodeUuid="150163a6-c2bd-5183-b831-a9ab9f17cd98" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQB1CSWI1.Pos.stVal" lnodeUuid="0d0a638c-3fdb-59e2-a940-17b043717b67" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQB2CSWI1.Pos.stVal" lnodeUuid="a93373ba-7250-5f92-9514-87105a7519b0" doName="Pos" daName="stVal"/>
                </eIEC61850-6-100:SignalRole>
                <eIEC61850-6-100:SignalRole name="Releases" uuid="937d66c2-3ab4-5529-ad68-c33c0f2f472c">
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB1CILO1.EnaOpn.stVal" lnodeUuid="30a46f93-7d83-5a72-8775-9194dd5256c5" doName="EnaOpn" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB1CILO1.EnaCls.stVal" lnodeUuid="30a46f93-7d83-5a72-8775-9194dd5256c5" doName="EnaCls" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB2CILO1.EnaOpn.stVal" lnodeUuid="709b8b6b-0c08-57f0-bb0a-3eaa45ad84ad" doName="EnaOpn" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB2CILO1.EnaCls.stVal" lnodeUuid="709b8b6b-0c08-57f0-bb0a-3eaa45ad84ad" doName="EnaCls" daName="stVal"/>
                </eIEC61850-6-100:SignalRole>
              </eIEC61850-6-100:FunctionRef>
            </eIEC61850-6-100:FunctionRoleContent>
            <eIEC61850-6-100:FunctionRoleContent roleInst="2">
              <eIEC61850-6-100:FunctionRef function="DEMO/E1/Q02/Interlocking" functionUuid="d494eb9f-172d-5fbd-94ce-d806f83afcda">
                <eIEC61850-6-100:SignalRole name="Positions" uuid="8ad6e34c-5467-549b-9258-06c836950248">
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QC1CSWI1.Pos.stVal" lnodeUuid="1d99879c-20cf-5d41-a082-2928c232a0f3" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QC11CSWI1.Pos.stVal" lnodeUuid="4674a7ea-79a6-596d-bbf7-8bd1d0af7b59" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QA1CSWI1.Pos.stVal" lnodeUuid="c7be9cac-561b-580d-afdc-f3ae432471b5" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB2CSWI1.Pos.stVal" lnodeUuid="c820a6b6-566f-5e1b-8f7c-87a469932a69" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQA1CSWI1.Pos.stVal" lnodeUuid="d36f10eb-1434-56f5-a524-60b06bd7932f" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQB1CSWI1.Pos.stVal" lnodeUuid="1a145047-3a31-542b-b708-2f483fadd09d" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/BCQB2CSWI1.Pos.stVal" lnodeUuid="d173f956-0492-50cf-adab-63a5e1643a60" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QC1CSWI1.Pos.stVal" lnodeUuid="d87529a9-1b0f-504a-8f1f-dfb643d537be" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QC21CSWI1.Pos.stVal" lnodeUuid="429ab532-3c23-5402-84b2-fc190fd714bc" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QA1CSWI1.Pos.stVal" lnodeUuid="ef64858a-a6a5-5616-bbd2-3b729d67086e" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB1CSWI1.Pos.stVal" lnodeUuid="4c6e7d39-0cca-589f-a969-72553dbf8c42" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQA1CSWI1.Pos.stVal" lnodeUuid="77fb96a1-463d-5c3a-85e6-5ac28afa5e7d" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQB1CSWI1.Pos.stVal" lnodeUuid="4fe9dc3b-17ba-57f3-b2d6-9860dff91897" doName="Pos" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/BCQB2CSWI1.Pos.stVal" lnodeUuid="e85c5215-1ce0-5ca4-8559-7b97d9fd50b7" doName="Pos" daName="stVal"/>
                </eIEC61850-6-100:SignalRole>
                <eIEC61850-6-100:SignalRole name="Releases" uuid="f3a19398-7c03-52d5-b84e-9c6187a391e8">
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB1CILO1.EnaOpn.stVal" lnodeUuid="df744283-42ca-58ed-b89f-ce11bc77003e" doName="EnaOpn" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB1/QB1CILO1.EnaCls.stVal" lnodeUuid="df744283-42ca-58ed-b89f-ce11bc77003e" doName="EnaCls" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB2CILO1.EnaOpn.stVal" lnodeUuid="d6d23a3b-3250-530d-aec7-52f67f184108" doName="EnaOpn" daName="stVal"/>
                  <eIEC61850-6-100:LNodeDataRef data="QB2/QB2CILO1.EnaCls.stVal" lnodeUuid="d6d23a3b-3250-530d-aec7-52f67f184108" doName="EnaCls" daName="stVal"/>
                </eIEC61850-6-100:SignalRole>
              </eIEC61850-6-100:FunctionRef>
            </eIEC61850-6-100:FunctionRoleContent>
          </eIEC61850-6-100:FunctionRole>
        </eIEC61850-6-100:Application>
      </Private>
      <Voltage unit="V" multiplier="k">110</Voltage>
      <Bay name="BB1" desc="Busbar 1" sxy:x="1" sxy:y="1" sxy:dir="horizontal" uuid="c0c6f332-ac31-58c2-9306-3b714e3bc313">
        <ConnectivityNode name="N" pathName="DEMO/E1/BB1/N" uuid="fb6a4f39-434a-5d8a-b547-b62e45ebe001"/>
      </Bay>
      <Bay name="BB2" desc="Busbar 2" sxy:x="1" sxy:y="2" sxy:dir="horizontal" uuid="07c1c8c3-062d-5d81-9792-40127bcbef82">
        <ConnectivityNode name="N" pathName="DEMO/E1/BB2/N" uuid="7ae2f42c-e0fa-571d-a46f-75e1d86f7b9b"/>
      </Bay>
      <Bay name="Q01" desc="Feeder 1" sxy:x="1" sxy:y="4" uuid="930c5e13-bdfa-5be1-8dd8-ca8cd5995056">
        <ConductingEquipment name="QB1" type="DIS" desc="Busbar 1 disconnector" sxy:x="1" sxy:y="1" uuid="3119b40f-bd72-5afd-9886-e98f60994635">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB1" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="ca0b44a6-dfc5-5066-ae54-3325361e47d6"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB1/N" substationName="DEMO" voltageLevelName="E1" bayName="BB1" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB2" type="DIS" desc="Busbar 2 disconnector" sxy:x="3" sxy:y="1" uuid="a9a28731-41bd-5c31-9e69-2c5205a3c19c">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB2" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="7ff52f94-5dc0-5f41-8d56-8a897602ff3f"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB2/N" substationName="DEMO" voltageLevelName="E1" bayName="BB2" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC1" type="DIS" desc="Earthing switch between the busbar disconnectors and the breaker" sxy:x="1" sxy:y="3" uuid="ba7e8551-70e2-5404-8adc-2fb410fbee34">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QC1" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="43ed5e8a-00c3-51c9-8efa-93787ee1d181"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q01/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N1"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConductingEquipment name="QA1" type="CBR" desc="Circuit breaker" sxy:x="2" sxy:y="4" uuid="43a398e3-640b-5fa3-add1-beb41347ec5d">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QA1" lnClass="XCBR" lnInst="1" lnType="Demo_XCBR" uuid="63fd7cac-f386-5b98-9cb9-b5989ca8f336"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q01/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N1"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N2"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB9" type="DIS" desc="Line disconnector" sxy:x="2" sxy:y="6" uuid="05204472-b2dd-59dc-b599-49c7df8f95cb">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB9" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="789d5499-9b78-531e-bb28-a1ee1f3c3201"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q01/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N2"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N3"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC9" type="DIS" desc="Line earthing switch" sxy:x="3" sxy:y="7" uuid="366d69f2-d3e3-5898-8321-dc7e11b50771">
          <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QC9" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="9e7af2ba-8b0b-56f8-814c-18319a85bb20"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q01/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N3"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q01/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConductingEquipment name="Line" type="IFL" desc="Overhead line" sxy:x="2" sxy:y="8" uuid="d02b1f13-f4e0-5405-ac98-6c8d4bf74441">
          <Terminal name="T1" connectivityNode="DEMO/E1/Q01/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q01" cNodeName="N3"/>
        </ConductingEquipment>
        <ConnectivityNode name="N1" pathName="DEMO/E1/Q01/N1" uuid="4f15394a-cf25-580a-9e13-44ed7be732eb"/>
        <ConnectivityNode name="grounded" pathName="DEMO/E1/Q01/grounded" uuid="4fb2580d-40e2-57d2-91bd-81c56cd402b1"/>
        <ConnectivityNode name="N2" pathName="DEMO/E1/Q01/N2" uuid="f7c39726-bf32-563c-9417-d32b845a71bc"/>
        <ConnectivityNode name="N3" pathName="DEMO/E1/Q01/N3" uuid="5ed62b13-2bcb-5d99-98f0-a83a8072753c"/>
        <Function name="Interlocking" desc="Interlocking of the busbar disconnectors" uuid="4cfa4619-17dc-54ea-8b41-6d7a1c048de7">
          <SubFunction name="QB1" desc="Release of QB1" uuid="b1174f85-c10e-5450-bca9-5cba8fe87934">
            <Private type="eIEC61850-6-100">
              <eIEC61850-6-100:BehaviorDescription name="QB1_Interlocking" desc="When QB1 may open or close" format="IEC 61131" fileReference="double_busbar_logic.xml" isSpecification="true" isSimulation="true" uuid="f805f873-80e1-5028-9202-319597daf35d">
                <eIEC61850-6-100:InputVar varName="QC1_Pos" dataName="QC1CSWI1.Pos.stVal" lnodeUuid="eb53ec34-7cde-5a7d-8aa8-c2cbfffc1278" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QC11_Pos" dataName="QC11CSWI1.Pos.stVal" lnodeUuid="6637fd0c-2029-5c9a-a2c4-ffca839563a9" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QA1_Pos" dataName="QA1CSWI1.Pos.stVal" lnodeUuid="17b47583-ea05-528f-a6bb-521435c12503" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QB2_Pos" dataName="QB2CSWI1.Pos.stVal" lnodeUuid="87ebf73a-569a-5471-b505-47d4a8f55841" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QA1_Pos" dataName="BCQA1CSWI1.Pos.stVal" lnodeUuid="1786125d-fcc4-58c3-b6cd-e9ee45caeb4d" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB1_Pos" dataName="BCQB1CSWI1.Pos.stVal" lnodeUuid="05f62dcd-1175-5b47-b266-d2700a54b029" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB2_Pos" dataName="BCQB2CSWI1.Pos.stVal" lnodeUuid="811928c2-20d5-5a38-9c6a-a3bbf2616cd4" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB1_EnaOpn" dataName="QB1CILO1.EnaOpn.stVal" lnodeUuid="30a46f93-7d83-5a72-8775-9194dd5256c5" doName="EnaOpn" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB1_EnaCls" dataName="QB1CILO1.EnaCls.stVal" lnodeUuid="30a46f93-7d83-5a72-8775-9194dd5256c5" doName="EnaCls" daName="stVal"/>
              </eIEC61850-6-100:BehaviorDescription>
            </Private>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="eb53ec34-7cde-5a7d-8aa8-c2cbfffc1278"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC11" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="6637fd0c-2029-5c9a-a2c4-ffca839563a9"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="17b47583-ea05-528f-a6bb-521435c12503"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="87ebf73a-569a-5471-b505-47d4a8f55841"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="1786125d-fcc4-58c3-b6cd-e9ee45caeb4d"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="05f62dcd-1175-5b47-b266-d2700a54b029"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="811928c2-20d5-5a38-9c6a-a3bbf2616cd4"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="3c1e38ac-a968-5e87-af9b-c0dc4c92c667"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" lnType="Demo_CILO" uuid="30a46f93-7d83-5a72-8775-9194dd5256c5"/>
          </SubFunction>
          <SubFunction name="QB2" desc="Release of QB2" uuid="8c620943-71db-5e70-a261-1b08ff4a2a61">
            <Private type="eIEC61850-6-100">
              <eIEC61850-6-100:BehaviorDescription name="QB2_Interlocking" desc="When QB2 may open or close" format="IEC 61131" fileReference="double_busbar_logic.xml" isSpecification="true" isSimulation="true" uuid="aef7ac6b-b73c-5346-a70b-b2d8f1448bf4">
                <eIEC61850-6-100:InputVar varName="QC1_Pos" dataName="QC1CSWI1.Pos.stVal" lnodeUuid="6d1022bf-8122-5410-86fc-7c74363b1a6e" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QC21_Pos" dataName="QC21CSWI1.Pos.stVal" lnodeUuid="6ea6bd9c-1b9c-5284-8ed2-1d201d2ab68b" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QA1_Pos" dataName="QA1CSWI1.Pos.stVal" lnodeUuid="eeb9d9e7-4cdf-5d4c-a030-9c2f15468fb0" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QB1_Pos" dataName="QB1CSWI1.Pos.stVal" lnodeUuid="507f0d91-66f7-5e8e-8ee2-91468609087f" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QA1_Pos" dataName="BCQA1CSWI1.Pos.stVal" lnodeUuid="150163a6-c2bd-5183-b831-a9ab9f17cd98" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB1_Pos" dataName="BCQB1CSWI1.Pos.stVal" lnodeUuid="0d0a638c-3fdb-59e2-a940-17b043717b67" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB2_Pos" dataName="BCQB2CSWI1.Pos.stVal" lnodeUuid="a93373ba-7250-5f92-9514-87105a7519b0" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB2_EnaOpn" dataName="QB2CILO1.EnaOpn.stVal" lnodeUuid="709b8b6b-0c08-57f0-bb0a-3eaa45ad84ad" doName="EnaOpn" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB2_EnaCls" dataName="QB2CILO1.EnaCls.stVal" lnodeUuid="709b8b6b-0c08-57f0-bb0a-3eaa45ad84ad" doName="EnaCls" daName="stVal"/>
              </eIEC61850-6-100:BehaviorDescription>
            </Private>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="6d1022bf-8122-5410-86fc-7c74363b1a6e"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC21" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="6ea6bd9c-1b9c-5284-8ed2-1d201d2ab68b"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="eeb9d9e7-4cdf-5d4c-a030-9c2f15468fb0"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="507f0d91-66f7-5e8e-8ee2-91468609087f"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="150163a6-c2bd-5183-b831-a9ab9f17cd98"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="0d0a638c-3fdb-59e2-a940-17b043717b67"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="a93373ba-7250-5f92-9514-87105a7519b0"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="763fde39-b000-58c6-97ce-a4d1b191bd1b"/>
            <LNode iedName="E1Q01BCU" ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" lnType="Demo_CILO" uuid="709b8b6b-0c08-57f0-bb0a-3eaa45ad84ad"/>
          </SubFunction>
        </Function>
      </Bay>
      <Bay name="Q02" desc="Feeder 2" sxy:x="6" sxy:y="4" uuid="2d877aa2-8a7f-59fe-9911-a9e6ff17ce01">
        <ConductingEquipment name="QB1" type="DIS" desc="Busbar 1 disconnector" sxy:x="1" sxy:y="1" uuid="d46e9007-01df-5027-ad93-becac6d816a6">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB1" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="96690773-6db2-5e98-bb90-f4368165ae40"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB1/N" substationName="DEMO" voltageLevelName="E1" bayName="BB1" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB2" type="DIS" desc="Busbar 2 disconnector" sxy:x="3" sxy:y="1" uuid="491cf0e9-1ab2-5d63-9541-0f15562b1e0e">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB2" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="fd2b50a6-1084-5b34-9606-1f3fa298d437"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB2/N" substationName="DEMO" voltageLevelName="E1" bayName="BB2" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC1" type="DIS" desc="Earthing switch between the busbar disconnectors and the breaker" sxy:x="1" sxy:y="3" uuid="ff068528-30af-5cc3-99cd-a88400425def">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QC1" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="59b9687f-62c3-5202-91db-0c32c6d9b842"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q02/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N1"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConductingEquipment name="QA1" type="CBR" desc="Circuit breaker" sxy:x="2" sxy:y="4" uuid="eb28c2c4-7bfc-5be2-ac61-e2e9b4d22274">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QA1" lnClass="XCBR" lnInst="1" lnType="Demo_XCBR" uuid="65cdaf5a-0447-55ed-910f-ee5c596fd7e3"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q02/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N1"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N2"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB9" type="DIS" desc="Line disconnector" sxy:x="2" sxy:y="6" uuid="f8ed1242-4fe9-54fe-8785-f952663a1898">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB9" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="b26e516f-0b9a-5854-b6d1-2c80ac8bda64"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q02/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N2"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N3"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC9" type="DIS" desc="Line earthing switch" sxy:x="3" sxy:y="7" uuid="54588c5e-4fed-5d69-884b-c60a27cba5e0">
          <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QC9" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="63109b45-da9f-5423-a553-4f52eb40419b"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q02/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N3"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q02/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConductingEquipment name="Line" type="IFL" desc="Overhead line" sxy:x="2" sxy:y="8" uuid="4f016ba9-ca99-5447-a42b-b0ebe36e9ce6">
          <Terminal name="T1" connectivityNode="DEMO/E1/Q02/N3" substationName="DEMO" voltageLevelName="E1" bayName="Q02" cNodeName="N3"/>
        </ConductingEquipment>
        <ConnectivityNode name="N1" pathName="DEMO/E1/Q02/N1" uuid="039fbd14-7146-51c8-9c53-f8ca229647cd"/>
        <ConnectivityNode name="grounded" pathName="DEMO/E1/Q02/grounded" uuid="f5d1d274-2cbb-5e87-a091-d7deab1aca18"/>
        <ConnectivityNode name="N2" pathName="DEMO/E1/Q02/N2" uuid="631e344c-79d1-5954-845d-aaef9ab46507"/>
        <ConnectivityNode name="N3" pathName="DEMO/E1/Q02/N3" uuid="b765dfec-1ada-5ee7-9e39-493a95a65ca0"/>
        <Function name="Interlocking" desc="Interlocking of the busbar disconnectors" uuid="d494eb9f-172d-5fbd-94ce-d806f83afcda">
          <SubFunction name="QB1" desc="Release of QB1" uuid="22abebee-8efb-5633-96cb-e2ff912dcb00">
            <Private type="eIEC61850-6-100">
              <eIEC61850-6-100:BehaviorDescription name="QB1_Interlocking" desc="When QB1 may open or close" format="IEC 61131" fileReference="double_busbar_logic.xml" isSpecification="true" isSimulation="true" uuid="d02ae70d-360d-555c-bf02-4417777cc1da">
                <eIEC61850-6-100:InputVar varName="QC1_Pos" dataName="QC1CSWI1.Pos.stVal" lnodeUuid="1d99879c-20cf-5d41-a082-2928c232a0f3" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QC11_Pos" dataName="QC11CSWI1.Pos.stVal" lnodeUuid="4674a7ea-79a6-596d-bbf7-8bd1d0af7b59" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QA1_Pos" dataName="QA1CSWI1.Pos.stVal" lnodeUuid="c7be9cac-561b-580d-afdc-f3ae432471b5" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QB2_Pos" dataName="QB2CSWI1.Pos.stVal" lnodeUuid="c820a6b6-566f-5e1b-8f7c-87a469932a69" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QA1_Pos" dataName="BCQA1CSWI1.Pos.stVal" lnodeUuid="d36f10eb-1434-56f5-a524-60b06bd7932f" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB1_Pos" dataName="BCQB1CSWI1.Pos.stVal" lnodeUuid="1a145047-3a31-542b-b708-2f483fadd09d" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB2_Pos" dataName="BCQB2CSWI1.Pos.stVal" lnodeUuid="d173f956-0492-50cf-adab-63a5e1643a60" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB1_EnaOpn" dataName="QB1CILO1.EnaOpn.stVal" lnodeUuid="df744283-42ca-58ed-b89f-ce11bc77003e" doName="EnaOpn" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB1_EnaCls" dataName="QB1CILO1.EnaCls.stVal" lnodeUuid="df744283-42ca-58ed-b89f-ce11bc77003e" doName="EnaCls" daName="stVal"/>
              </eIEC61850-6-100:BehaviorDescription>
            </Private>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="1d99879c-20cf-5d41-a082-2928c232a0f3"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC11" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="4674a7ea-79a6-596d-bbf7-8bd1d0af7b59"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="c7be9cac-561b-580d-afdc-f3ae432471b5"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="c820a6b6-566f-5e1b-8f7c-87a469932a69"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="d36f10eb-1434-56f5-a524-60b06bd7932f"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="1a145047-3a31-542b-b708-2f483fadd09d"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="d173f956-0492-50cf-adab-63a5e1643a60"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="79b07798-7990-57f0-bd31-ad843b9e6029"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" lnType="Demo_CILO" uuid="df744283-42ca-58ed-b89f-ce11bc77003e"/>
          </SubFunction>
          <SubFunction name="QB2" desc="Release of QB2" uuid="e68ccba8-e45e-56ae-9298-bf30eb6d0513">
            <Private type="eIEC61850-6-100">
              <eIEC61850-6-100:BehaviorDescription name="QB2_Interlocking" desc="When QB2 may open or close" format="IEC 61131" fileReference="double_busbar_logic.xml" isSpecification="true" isSimulation="true" uuid="d5900cce-bb69-5e41-9eea-e8ff5d2a17c4">
                <eIEC61850-6-100:InputVar varName="QC1_Pos" dataName="QC1CSWI1.Pos.stVal" lnodeUuid="d87529a9-1b0f-504a-8f1f-dfb643d537be" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QC21_Pos" dataName="QC21CSWI1.Pos.stVal" lnodeUuid="429ab532-3c23-5402-84b2-fc190fd714bc" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QA1_Pos" dataName="QA1CSWI1.Pos.stVal" lnodeUuid="ef64858a-a6a5-5616-bbd2-3b729d67086e" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="QB1_Pos" dataName="QB1CSWI1.Pos.stVal" lnodeUuid="4c6e7d39-0cca-589f-a969-72553dbf8c42" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QA1_Pos" dataName="BCQA1CSWI1.Pos.stVal" lnodeUuid="77fb96a1-463d-5c3a-85e6-5ac28afa5e7d" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB1_Pos" dataName="BCQB1CSWI1.Pos.stVal" lnodeUuid="4fe9dc3b-17ba-57f3-b2d6-9860dff91897" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:InputVar varName="BC_QB2_Pos" dataName="BCQB2CSWI1.Pos.stVal" lnodeUuid="e85c5215-1ce0-5ca4-8559-7b97d9fd50b7" doName="Pos" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB2_EnaOpn" dataName="QB2CILO1.EnaOpn.stVal" lnodeUuid="d6d23a3b-3250-530d-aec7-52f67f184108" doName="EnaOpn" daName="stVal"/>
                <eIEC61850-6-100:OutputVar varName="QB2_EnaCls" dataName="QB2CILO1.EnaCls.stVal" lnodeUuid="d6d23a3b-3250-530d-aec7-52f67f184108" doName="EnaCls" daName="stVal"/>
              </eIEC61850-6-100:BehaviorDescription>
            </Private>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="d87529a9-1b0f-504a-8f1f-dfb643d537be"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC21" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="429ab532-3c23-5402-84b2-fc190fd714bc"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="ef64858a-a6a5-5616-bbd2-3b729d67086e"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="4c6e7d39-0cca-589f-a969-72553dbf8c42"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQA1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="77fb96a1-463d-5c3a-85e6-5ac28afa5e7d"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB1" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="4fe9dc3b-17ba-57f3-b2d6-9860dff91897"/>
            <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="e85c5215-1ce0-5ca4-8559-7b97d9fd50b7"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" lnType="Demo_CSWI" uuid="e692c1a6-8d5b-5447-b6a1-a3202c9e1ff6"/>
            <LNode iedName="E1Q02BCU" ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" lnType="Demo_CILO" uuid="d6d23a3b-3250-530d-aec7-52f67f184108"/>
          </SubFunction>
        </Function>
      </Bay>
      <Bay name="Q09" desc="Bus coupler" sxy:x="11" sxy:y="4" uuid="46ab47fd-5d6e-5299-a21f-091c73619375">
        <ConductingEquipment name="QB1" type="DIS" desc="Coupler disconnector, busbar 1" sxy:x="1" sxy:y="1" uuid="7a8b93d3-aa90-5589-9ed4-55fd7a89b989">
          <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB1" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="7f7d6f47-cd7b-5454-8cda-d8d368663489"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB1/N" substationName="DEMO" voltageLevelName="E1" bayName="BB1" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q09/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="N1"/>
        </ConductingEquipment>
        <ConductingEquipment name="QA1" type="CBR" desc="Coupler circuit breaker" sxy:x="2" sxy:y="3" uuid="148150f6-eacb-5016-a4df-d2fcbc0276e0">
          <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQA1" lnClass="XCBR" lnInst="1" lnType="Demo_XCBR" uuid="f89b2b2e-79dc-510e-8a75-e2432f73acaa"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q09/N1" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="N1"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q09/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="N2"/>
        </ConductingEquipment>
        <ConductingEquipment name="QB2" type="DIS" desc="Coupler disconnector, busbar 2" sxy:x="3" sxy:y="1" uuid="9d2bb0d9-04e0-560e-9a8c-f73855e25a36">
          <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="BCQB2" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="90399920-acfd-5734-ab55-2eb235dbdef3"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/Q09/N2" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="N2"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/BB2/N" substationName="DEMO" voltageLevelName="E1" bayName="BB2" cNodeName="N"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC11" type="DIS" desc="Earthing switch of busbar 1" sxy:x="1" sxy:y="5" uuid="5e0e266f-3bd2-5d45-a25f-bf70aa388132">
          <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC11" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="3c6d6d21-7a72-57e0-a50b-01d89a223aa9"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB1/N" substationName="DEMO" voltageLevelName="E1" bayName="BB1" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q09/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConductingEquipment name="QC21" type="DIS" desc="Earthing switch of busbar 2" sxy:x="3" sxy:y="5" uuid="336cbbc0-e2fb-5f10-9f45-942195f3a234">
          <LNode iedName="E1Q09BCU" ldInst="CTRL" prefix="QC21" lnClass="XSWI" lnInst="1" lnType="Demo_XSWI" uuid="72deaf17-76f1-558d-8e13-b7c610b6cf33"/>
          <Terminal name="T1" connectivityNode="DEMO/E1/BB2/N" substationName="DEMO" voltageLevelName="E1" bayName="BB2" cNodeName="N"/>
          <Terminal name="T2" connectivityNode="DEMO/E1/Q09/grounded" substationName="DEMO" voltageLevelName="E1" bayName="Q09" cNodeName="grounded"/>
        </ConductingEquipment>
        <ConnectivityNode name="N1" pathName="DEMO/E1/Q09/N1" uuid="9b6265c8-7a93-5da5-981e-6bdb456929c4"/>
        <ConnectivityNode name="N2" pathName="DEMO/E1/Q09/N2" uuid="801cf5ef-517a-5770-8114-9dc0e15a462b"/>
        <ConnectivityNode name="grounded" pathName="DEMO/E1/Q09/grounded" uuid="6e79754e-3854-522a-a139-5e50883d4dbc"/>
      </Bay>
    </VoltageLevel>
  </Substation>
  <Communication>
    <SubNetwork name="StationBus" type="8-MMS">
      <ConnectedAP iedName="E1Q01BCU" apName="S1">
        <Address>
          <P type="IP">192.0.2.11</P>
          <P type="IP-SUBNET">255.255.255.0</P>
          <P type="OSI-TSEL">0001</P>
          <P type="OSI-SSEL">0001</P>
          <P type="OSI-PSEL">00000001</P>
        </Address>
      </ConnectedAP>
      <ConnectedAP iedName="E1Q02BCU" apName="S1">
        <Address>
          <P type="IP">192.0.2.12</P>
          <P type="IP-SUBNET">255.255.255.0</P>
          <P type="OSI-TSEL">0001</P>
          <P type="OSI-SSEL">0001</P>
          <P type="OSI-PSEL">00000001</P>
        </Address>
      </ConnectedAP>
      <ConnectedAP iedName="E1Q09BCU" apName="S1">
        <Address>
          <P type="IP">192.0.2.13</P>
          <P type="IP-SUBNET">255.255.255.0</P>
          <P type="OSI-TSEL">0001</P>
          <P type="OSI-SSEL">0001</P>
          <P type="OSI-PSEL">00000001</P>
        </Address>
      </ConnectedAP>
    </SubNetwork>
  </Communication>
  <IED name="E1Q01BCU" desc="Feeder 1, bay controller" manufacturer="Example Maker" type="Example Bay Controller" configVersion="1" originalSclVersion="2007" originalSclRevision="C" originalSclRelease="5" uuid="bb4e60db-f7cc-5e09-b787-45fe69e6adab">
    <Services nameLength="64">
      <DynAssociation max="5"/>
      <GetDirectory/>
      <GetDataObjectDefinition/>
      <DataObjectDirectory/>
      <GetDataSetValue/>
      <DataSetDirectory/>
      <ConfDataSet max="10" maxAttributes="100"/>
      <ReadWrite/>
      <ConfReportControl max="10"/>
      <GetCBValues/>
    </Services>
    <AccessPoint name="S1">
      <Server>
        <Authentication none="true"/>
        <LDevice inst="CTRL" desc="Control and interlocking">
          <LN0 lnClass="LLN0" inst="" lnType="Demo_LLN0">
            <DataSet name="Positions">
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
            </DataSet>
            <ReportControl name="Positions" datSet="Positions" rptID="Positions" confRev="1" buffered="true" bufTime="100">
              <TrgOps dchg="true" qchg="true" gi="true"/>
              <OptFields seqNum="true" timeStamp="true" dataSet="true" reasonCode="true"/>
              <RptEnabled max="2"/>
            </ReportControl>
          </LN0>
          <LN lnClass="LPHD" inst="1" lnType="Demo_LPHD"/>
          <LN prefix="QB1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB1" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QB2" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB2" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB2" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC1" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QA1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QA1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QA1" lnClass="XCBR" inst="1" lnType="Demo_XCBR"/>
          <LN prefix="QB9" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB9" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB9" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC9" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC9" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC9" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <IED name="E1Q02BCU" desc="Feeder 2, bay controller" manufacturer="Example Maker" type="Example Bay Controller" configVersion="1" originalSclVersion="2007" originalSclRevision="C" originalSclRelease="5" uuid="3e6cbb57-f682-5ea6-aaf0-9b3fdfbabdc8">
    <Services nameLength="64">
      <DynAssociation max="5"/>
      <GetDirectory/>
      <GetDataObjectDefinition/>
      <DataObjectDirectory/>
      <GetDataSetValue/>
      <DataSetDirectory/>
      <ConfDataSet max="10" maxAttributes="100"/>
      <ReadWrite/>
      <ConfReportControl max="10"/>
      <GetCBValues/>
    </Services>
    <AccessPoint name="S1">
      <Server>
        <Authentication none="true"/>
        <LDevice inst="CTRL" desc="Control and interlocking">
          <LN0 lnClass="LLN0" inst="" lnType="Demo_LLN0">
            <DataSet name="Positions">
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB2" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QA1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QB9" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC9" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
            </DataSet>
            <ReportControl name="Positions" datSet="Positions" rptID="Positions" confRev="1" buffered="true" bufTime="100">
              <TrgOps dchg="true" qchg="true" gi="true"/>
              <OptFields seqNum="true" timeStamp="true" dataSet="true" reasonCode="true"/>
              <RptEnabled max="2"/>
            </ReportControl>
          </LN0>
          <LN lnClass="LPHD" inst="1" lnType="Demo_LPHD"/>
          <LN prefix="QB1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB1" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QB2" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB2" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB2" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC1" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QA1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QA1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QA1" lnClass="XCBR" inst="1" lnType="Demo_XCBR"/>
          <LN prefix="QB9" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QB9" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QB9" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC9" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC9" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC9" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <IED name="E1Q09BCU" desc="Bus coupler, bay controller" manufacturer="Example Maker" type="Example Bay Controller" configVersion="1" originalSclVersion="2007" originalSclRevision="C" originalSclRelease="5" uuid="6a83fb07-633f-5611-b0e2-711ecabf8c44">
    <Services nameLength="64">
      <DynAssociation max="5"/>
      <GetDirectory/>
      <GetDataObjectDefinition/>
      <DataObjectDirectory/>
      <GetDataSetValue/>
      <DataSetDirectory/>
      <ConfDataSet max="10" maxAttributes="100"/>
      <ReadWrite/>
      <ConfReportControl max="10"/>
      <GetCBValues/>
    </Services>
    <AccessPoint name="S1">
      <Server>
        <Authentication none="true"/>
        <LDevice inst="CTRL" desc="Control and interlocking">
          <LN0 lnClass="LLN0" inst="" lnType="Demo_LLN0">
            <DataSet name="Positions">
              <FCDA ldInst="CTRL" prefix="BCQB1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQA1" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQB2" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC11" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC21" lnClass="CSWI" lnInst="1" doName="Pos" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQB1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQB1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQA1" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQA1" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQB2" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="BCQB2" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC11" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC11" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC21" lnClass="CILO" lnInst="1" doName="EnaOpn" fc="ST"/>
              <FCDA ldInst="CTRL" prefix="QC21" lnClass="CILO" lnInst="1" doName="EnaCls" fc="ST"/>
            </DataSet>
            <ReportControl name="Positions" datSet="Positions" rptID="Positions" confRev="1" buffered="true" bufTime="100">
              <TrgOps dchg="true" qchg="true" gi="true"/>
              <OptFields seqNum="true" timeStamp="true" dataSet="true" reasonCode="true"/>
              <RptEnabled max="2"/>
            </ReportControl>
          </LN0>
          <LN lnClass="LPHD" inst="1" lnType="Demo_LPHD"/>
          <LN prefix="BCQB1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="BCQB1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="BCQB1" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="BCQA1" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="BCQA1" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="BCQA1" lnClass="XCBR" inst="1" lnType="Demo_XCBR"/>
          <LN prefix="BCQB2" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="BCQB2" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="BCQB2" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC11" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC11" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC11" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
          <LN prefix="QC21" lnClass="CSWI" inst="1" lnType="Demo_CSWI"/>
          <LN prefix="QC21" lnClass="CILO" inst="1" lnType="Demo_CILO"/>
          <LN prefix="QC21" lnClass="XSWI" inst="1" lnType="Demo_XSWI"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <DataTypeTemplates>
    <LNodeType id="Demo_LLN0" lnClass="LLN0">
      <DO name="NamPlt" type="Demo_LPL"/>
      <DO name="Beh" type="Demo_ENS_Beh"/>
      <DO name="Health" type="Demo_ENS_Health"/>
      <DO name="Mod" type="Demo_ENC_Mod"/>
    </LNodeType>
    <LNodeType id="Demo_LPHD" lnClass="LPHD">
      <DO name="PhyNam" type="Demo_DPL"/>
      <DO name="PhyHealth" type="Demo_ENS_Health"/>
      <DO name="Proxy" type="Demo_SPS"/>
    </LNodeType>
    <LNodeType id="Demo_CSWI" lnClass="CSWI">
      <DO name="Beh" type="Demo_ENS_Beh"/>
      <DO name="Pos" type="Demo_DPC"/>
    </LNodeType>
    <LNodeType id="Demo_CILO" lnClass="CILO">
      <DO name="Beh" type="Demo_ENS_Beh"/>
      <DO name="EnaOpn" type="Demo_SPS"/>
      <DO name="EnaCls" type="Demo_SPS"/>
    </LNodeType>
    <LNodeType id="Demo_XCBR" lnClass="XCBR">
      <DO name="Beh" type="Demo_ENS_Beh"/>
      <DO name="Pos" type="Demo_DPC_status"/>
      <DO name="BlkOpn" type="Demo_SPC"/>
      <DO name="BlkCls" type="Demo_SPC"/>
      <DO name="Loc" type="Demo_SPS"/>
      <DO name="OpCnt" type="Demo_INS"/>
    </LNodeType>
    <LNodeType id="Demo_XSWI" lnClass="XSWI">
      <DO name="Beh" type="Demo_ENS_Beh"/>
      <DO name="Pos" type="Demo_DPC_status"/>
      <DO name="BlkOpn" type="Demo_SPC"/>
      <DO name="BlkCls" type="Demo_SPC"/>
      <DO name="Loc" type="Demo_SPS"/>
      <DO name="OpCnt" type="Demo_INS"/>
      <DO name="SwTyp" type="Demo_ENS_SwTyp"/>
    </LNodeType>
    <DOType id="Demo_SPS" cdc="SPS">
      <DA name="stVal" bType="BOOLEAN" fc="ST" dchg="true"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
    </DOType>
    <DOType id="Demo_INS" cdc="INS">
      <DA name="stVal" bType="INT32" fc="ST" dchg="true"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
    </DOType>
    <DOType id="Demo_DPC_status" cdc="DPC">
      <DA name="stVal" bType="Dbpos" fc="ST" dchg="true"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
      <DA name="ctlModel" bType="Enum" fc="CF" type="Demo_CtlModels"><Val>status-only</Val></DA>
    </DOType>
    <DOType id="Demo_SPC" cdc="SPC">
      <DA name="stVal" bType="BOOLEAN" fc="ST" dchg="true"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
      <DA name="ctlModel" bType="Enum" fc="CF" type="Demo_CtlModels"><Val>status-only</Val></DA>
    </DOType>
    <DOType id="Demo_DPC" cdc="DPC">
      <DA name="stVal" bType="Dbpos" fc="ST" dchg="true"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
      <DA name="ctlModel" bType="Enum" fc="CF" type="Demo_CtlModels"><Val>direct-with-normal-security</Val></DA>
      <DA name="Oper" bType="Struct" fc="CO" type="Demo_Oper"/>
    </DOType>
    <DOType id="Demo_ENS_Beh" cdc="ENS">
      <DA name="stVal" bType="Enum" fc="ST" dchg="true" type="Demo_Beh"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
    </DOType>
    <DOType id="Demo_ENS_Health" cdc="ENS">
      <DA name="stVal" bType="Enum" fc="ST" dchg="true" type="Demo_Health"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
    </DOType>
    <DOType id="Demo_ENS_SwTyp" cdc="ENS">
      <DA name="stVal" bType="Enum" fc="ST" dchg="true" type="Demo_SwTyp"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
    </DOType>
    <DOType id="Demo_ENC_Mod" cdc="ENC">
      <DA name="stVal" bType="Enum" fc="ST" dchg="true" type="Demo_Beh"/>
      <DA name="q" bType="Quality" fc="ST" qchg="true"/>
      <DA name="t" bType="Timestamp" fc="ST"/>
      <DA name="ctlModel" bType="Enum" fc="CF" type="Demo_CtlModels"><Val>status-only</Val></DA>
    </DOType>
    <DOType id="Demo_LPL" cdc="LPL">
      <DA name="vendor" bType="VisString255" fc="DC"><Val>Example Maker</Val></DA>
      <DA name="swRev" bType="VisString255" fc="DC"><Val>1.0</Val></DA>
      <DA name="configRev" bType="VisString255" fc="DC"><Val>1</Val></DA>
      <DA name="ldNs" bType="VisString255" fc="EX"><Val>IEC 61850-7-4:2007B4</Val></DA>
    </DOType>
    <DOType id="Demo_DPL" cdc="DPL">
      <DA name="vendor" bType="VisString255" fc="DC"><Val>Example Maker</Val></DA>
      <DA name="model" bType="VisString255" fc="DC"><Val>Example Bay Controller</Val></DA>
    </DOType>
    <DAType id="Demo_Oper">
      <BDA name="ctlVal" bType="BOOLEAN"/>
      <BDA name="origin" bType="Struct" type="Demo_Originator"/>
      <BDA name="ctlNum" bType="INT8U"/>
      <BDA name="T" bType="Timestamp"/>
      <BDA name="Test" bType="BOOLEAN"/>
      <BDA name="Check" bType="Check"/>
      <ProtNs>IEC 61850-8-1:2003</ProtNs>
    </DAType>
    <DAType id="Demo_Originator">
      <BDA name="orCat" bType="Enum" type="Demo_OrCat"/>
      <BDA name="orIdent" bType="Octet64"/>
    </DAType>
    <EnumType id="Demo_Beh">
      <EnumVal ord="1">on</EnumVal>
      <EnumVal ord="2">blocked</EnumVal>
      <EnumVal ord="3">test</EnumVal>
      <EnumVal ord="4">test/blocked</EnumVal>
      <EnumVal ord="5">off</EnumVal>
    </EnumType>
    <EnumType id="Demo_Health">
      <EnumVal ord="1">Ok</EnumVal>
      <EnumVal ord="2">Warning</EnumVal>
      <EnumVal ord="3">Alarm</EnumVal>
    </EnumType>
    <EnumType id="Demo_SwTyp">
      <EnumVal ord="1">Load Break</EnumVal>
      <EnumVal ord="2">Disconnector</EnumVal>
      <EnumVal ord="3">Earthing Switch</EnumVal>
      <EnumVal ord="4">High Speed Earthing Switch</EnumVal>
    </EnumType>
    <EnumType id="Demo_CtlModels">
      <EnumVal ord="0">status-only</EnumVal>
      <EnumVal ord="1">direct-with-normal-security</EnumVal>
      <EnumVal ord="2">sbo-with-normal-security</EnumVal>
      <EnumVal ord="3">direct-with-enhanced-security</EnumVal>
      <EnumVal ord="4">sbo-with-enhanced-security</EnumVal>
    </EnumType>
    <EnumType id="Demo_OrCat">
      <EnumVal ord="0">not-supported</EnumVal>
      <EnumVal ord="1">bay-control</EnumVal>
      <EnumVal ord="2">station-control</EnumVal>
      <EnumVal ord="3">remote-control</EnumVal>
      <EnumVal ord="4">automatic-bay</EnumVal>
      <EnumVal ord="5">automatic-station</EnumVal>
      <EnumVal ord="6">automatic-remote</EnumVal>
      <EnumVal ord="7">maintenance</EnumVal>
      <EnumVal ord="8">process</EnumVal>
    </EnumType>
  </DataTypeTemplates>
</SCL>
