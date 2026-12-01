"use strict";
const LensFixtures = (() => {
  const click=(target,x,y,state)=>({action:{type:"click",target,x,y},state});
  const type=(target,value,state)=>({action:{type:"type",target,value},state});
  const key=(value,state)=>({action:{type:"key",value},state});
  const goal=(id,label,state,after=[])=>({id,label,after,match:{state}});
  const run=(id,label,steps)=>({id,label,steps});
  const opened=click("Export",.88,.12,{dialog:"export"});
  const format=click("PDF",.61,.44,{format:"pdf"});
  const destination=click("Local folder",.42,.65,{destination:"local"});
  const saved=click("Save",.81,.81,{saved:"report.pdf"});
  const exportPath=[opened,format,destination,saved];
  const exportTask={version:1,title:"Export a report",reference:exportPath,
    milestones:[goal("open","Open export dialog",{dialog:"export"}),goal("format","Select PDF",{format:"pdf"},["open"]),
      goal("location","Choose destination",{destination:"local"},["open"]),goal("save","Save report",{saved:"report.pdf"},["format","location"])],
    candidates:[run("detour","Pointer detour",[opened,click("Preview",.28,.38,{preview:true}),{...format,action:{...format.action,x:.65}},destination,saved]),
      run("shortcut","Keyboard path",[key("Ctrl+E",{dialog:"export"}),destination,format,key("Enter",{saved:"report.pdf"})]),
      run("early","Premature save",[opened,format,saved,destination])]};
  const search=type("Search","aurora",{query:"aurora"}), filter=click("Images",.34,.24,{tab:"images"}), pick=click("Aurora",.62,.51,{selection:"aurora"}), add=key("Enter",{board:"aurora"});
  const searchTask={version:1,title:"Collect an image",reference:[search,filter,pick,add],
    milestones:[goal("query","Enter search",{query:"aurora"}),goal("image","Filter images",{tab:"images"},["query"]),
      goal("select","Select result",{selection:"aurora"},["image"]),goal("collect","Add to board",{board:"aurora"},["select"])],
    candidates:[run("typo","Corrected query",[type("Search","aurrora",{query:"aurrora"}),search,filter,pick,add]),run("direct","Direct path",[search,filter,pick,add]),run("partial","Stopped at filter",[search,filter])]};
  const chart=click("Chart",.55,.32,{object:"chart"}), rename=type("Title","Q4 trend",{title:"Q4 trend"}), accent=click("Teal",.72,.58,{color:"teal"}), publish=click("Apply",.83,.75,{applied:true});
  const chartTask={version:1,title:"Style a chart",reference:[chart,rename,accent,publish],
    milestones:[goal("select","Select chart",{object:"chart"}),goal("rename","Set title",{title:"Q4 trend"},["select"]),
      goal("theme","Set color",{color:"teal"},["select"]),goal("apply","Apply style",{applied:true},["rename","theme"])],
    candidates:[run("palette","Palette first",[chart,accent,rename,publish]),run("wrong","Wrong color",[chart,rename,click("Mint",.75,.58,{color:"mint"}),publish]),run("empty","Empty recording",[])]};
  return [exportTask,searchTask,chartTask];
})();
if(typeof module!=="undefined" && module.exports) module.exports=LensFixtures;
else globalThis.LensFixtures=LensFixtures;

