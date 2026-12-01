"use strict";
const $=id=>document.getElementById(id);
const percent=x=>(x*100).toFixed(1).replace(/\.0$/,"")+"%";
function element(tag,text,cls) {
  const e=document.createElement(tag);
  if(text!==undefined) e.textContent=text;
  if(cls) e.className=cls;
  return e;
}
function addOption(text,value) {
  const option=element("option",text); option.value=value; $("fixture").append(option);
}
let bundle,report,currentRun=0,selectedOp=0;
function chooseBundle(data) {
  const result=TrajectoryLens.evaluate(data);
  bundle=data;report=result;currentRun=0;
  $("completed").textContent=result.summary.completed+" / "+result.summary.count;
  $("coverage").textContent=percent(result.summary.meanCoverage);
  $("similarity").textContent=percent(result.summary.meanSimilarity);
  $("evidence").replaceChildren();
  result.summary.milestones.forEach((m,i)=>{
    const row=element("div",undefined,"rollup"), bar=element("meter");
    bar.min=0;bar.max=report.runs.length;bar.value=m.met;
    const label=data.milestones[i].label || m.id;
    bar.setAttribute("aria-label",label+" reached by "+m.met+" of "+bar.max+" runs");
    row.append(element("span",label),element("span",m.met+"/"+bar.max),bar);$("evidence").append(row);
  });
  chooseRun(0);
}
function chooseRun(i) {
  currentRun=i;
  const run=report.runs[i];
  selectedOp=Math.max(0,run.alignment.operations.findIndex(op=>op.kind!=="match"));
  $("run-list").replaceChildren();
  report.runs.forEach((r,index)=>{
    const button=element("button",undefined,"run");
    button.append(element("b",r.label),element("small",r.steps+" steps · "+percent(r.coverage)+" goals"));
    button.setAttribute("aria-pressed",index===i);
    button.addEventListener("click",()=>{chooseRun(index);$("run-list").children[index].focus()});
    $("run-list").append(button);
  });
  $("run-name").textContent=run.label;
  $("status").textContent=run.complete?"Goal complete":"Incomplete";
  $("status").classList.toggle("partial",!run.complete);
  $("distance").textContent="Edit cost "+run.alignment.distance.toFixed(2);
  $("path-score").textContent=percent(run.alignment.similarity)+" path similarity";
  $("goal-score").textContent=percent(run.coverage)+" goal coverage";
  const names=new Map(bundle.milestones.map(m=>[m.id,m.label || m.id]));
  $("goals").replaceChildren();
  for(const m of run.milestones) {
    const row=element("tr");
    const evidence=m.status==="met" ? "Step "+m.step : m.status==="unseen" ? "Unseen" : "Too early at step "+m.firstEvidence;
    row.append(element("td",m.label),element("td",m.after.map(id=>names.get(id)).join(", ") || "—"),element("td",evidence,m.status==="met"?"":"warn"));
    $("goals").append(row);
  }
  drawOps();
}
function describe(s) {
  if(!s) return "—";
  const a=s.action;
  return [a.type,a.target,a.value===undefined?undefined:JSON.stringify(a.value)].filter(x=>x!==undefined).join(" · ");
}
function drawOps() {
  const run=report.runs[currentRun], ops=run.alignment.operations;
  const visible=ops.map((op,index)=>({op,index})).filter(({op})=>!$("changes").checked || op.kind!=="match");
  $("ops").replaceChildren();
  if(!visible.length) {
    $("ops").append(element("small",ops.length?"All aligned actions match.":"Both traces are empty."));
    $("detail").hidden=true;return;
  }
  $("detail").hidden=false;
  if(!visible.some(o=>o.index===selectedOp))selectedOp=visible[0].index;
  const symbols={match:"=",change:"≈",extra:"+",missing:"−"};
  for(const {op,index} of visible) {
    const text=[op.reference ?? "·",symbols[op.kind],op.candidate ?? "·"].join(" ");
    const button=element("button",text,"op "+op.kind);
    button.setAttribute("aria-pressed",index===selectedOp);
    button.setAttribute("aria-label",op.kind+", reference "+(op.reference ?? "none")+", candidate "+(op.candidate ?? "none"));
    button.addEventListener("click",()=>{
      selectedOp=index;drawOps();$("ops").querySelector('[aria-pressed="true"]').focus();
    });
    $("ops").append(button);
  }
  const op=ops[selectedOp], ref=bundle.reference[op.reference-1], cand=bundle.candidates[currentRun].steps[op.candidate-1];
  $("ref-action").textContent=describe(ref);$("cand-action").textContent=describe(cand);
  $("explain").textContent="Cost "+op.cost.toFixed(3)+" · "+(op.reasons.join("; ") || "actions agree");
  $("pointer").hidden=ref?.action.x===undefined && cand?.action.x===undefined;
  for(const [id,s] of [["ref-point",ref],["cand-point",cand]]) {
    const pt=$(id);pt.hidden=s?.action.x===undefined;
    if(!pt.hidden) {pt.style.left=percent(s.action.x);pt.style.top=percent(s.action.y);}
  }
}
LensFixtures.forEach((d,i)=>addOption(d.title,i));
const served = ["http:", "https:"].includes(location.protocol);
const bundleNotice = element("small");
bundleNotice.setAttribute("role", "status");
bundleNotice.hidden = true;
$("fixture").after(bundleNotice);
if (served) addOption("Recorded print proof", "recording");
let selectedBundle = "0";
let importedBundle;
let pendingLoad;
function notice(message) {
  bundleNotice.textContent = message;
  bundleNotice.hidden = !message;
}
function cancelLoad() {
  pendingLoad?.abort();
  pendingLoad = undefined;
  notice("");
}
function reflectSelection(value) {
  selectedBundle = value;
  $("fixture").value = value;
  if (!served) return;
  const url = new URL(location.href);
  if (value === "recording") url.searchParams.set("example", "recording");
  else if (url.searchParams.get("example") === "recording") url.searchParams.delete("example");
  if (url.href !== location.href) history.replaceState(null, "", url);
}
async function selectBundle(value) {
  cancelLoad();
  if (value !== "recording") {
    chooseBundle(value === "custom" ? importedBundle : LensFixtures[Number(value)]);
    reflectSelection(value);
    return;
  }
  const controller = new AbortController();
  pendingLoad = controller;
  notice("Loading browser recording…");
  try {
    const response = await fetch("examples/playwright/comparison.json", {signal:controller.signal});
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    if (controller !== pendingLoad) return;
    chooseBundle(data);
    reflectSelection(value);
    notice("");
  } catch (error) {
    if (controller !== pendingLoad) return;
    reflectSelection(selectedBundle);
    notice("Could not load recording. Retry or import its JSON file.");
  } finally {
    if (controller === pendingLoad) pendingLoad = undefined;
  }
}
$("fixture").addEventListener("change", () => selectBundle($("fixture").value));
$("changes").addEventListener("change",drawOps);
$("edit").addEventListener("click",()=>{
  $("json").value=JSON.stringify(bundle,null,2);$("error").textContent="";$("file").value="";$("editor").showModal();
});
$("file").addEventListener("change",async()=>{
  const file=$("file").files[0]; if(!file)return;
  try{
    if(file.size>2*1024*1024)throw new Error("Choose a JSON file of 2 MiB or less.");
    $("json").value=(await file.text()).replace(/^\uFEFF/,"");$("error").textContent="";
  }catch(e){$("error").textContent=e.message;}
});
$("apply").addEventListener("click",()=>{
  try {
    if($("json").value.length>2*1024*1024)throw new Error("Bundle exceeds the editor limit.");
    chooseBundle(JSON.parse($("json").value));
    $("fixture").querySelector('option[value="custom"]')?.remove();
    cancelLoad();
    importedBundle = bundle;
    addOption(bundle.title,"custom");reflectSelection("custom");$("editor").close();
  } catch(e){$("error").textContent=e.message;}
});
$("download").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json"}));
  const link=element("a");link.href=url;link.download="trajectory-report.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
chooseBundle(LensFixtures[0]);

if (served && new URLSearchParams(location.search).get("example") === "recording") {
  $("fixture").value = "recording";
  selectBundle("recording");
}
