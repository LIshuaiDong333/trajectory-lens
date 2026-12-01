"use strict";

const TrajectoryLens = (() => {
  const types = new Set(["click", "type", "key", "scroll", "wait", "navigate"]);
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const record = obj => obj !== null && typeof obj === "object" && !Array.isArray(obj);
  const scalar = x => x === null || typeof x === "string" || typeof x === "boolean" || Number.isFinite(x);
  const round = x => Math.round(x * 1e8) / 1e8;
  function check(test, message) { if (!test) throw new Error(message); }
  function fields(obj, allowed, path) {
    check(record(obj), path + " must be an object");
    for (const key of Object.keys(obj)) check(allowed.includes(key), path + ": unknown field " + key);
  }
  function action(a, path, partial) {
    fields(a, ["type","target","value","x","y"], path);
    if (!partial || has(a, "type")) check(types.has(a.type), path + ": unsupported action type");
    for (const key of ["target","value"]) if (has(a,key)) check(typeof a[key] === "string", path + "." + key + " must be text");
    check(has(a,"x") === has(a,"y"), path + ": provide both x and y");
    if (has(a,"x")) for (const key of ["x","y"]) check(Number.isFinite(a[key]) && a[key]>=0 && a[key]<=1, path + ": coordinates must be in [0,1]");
  }
  function step(s, path, partial = false) {
    fields(s, ["action","state"], path);
    if (!partial || has(s,"action")) action(s.action, path+".action", partial);
    if (has(s,"state")) check(record(s.state) && Object.values(s.state).every(scalar), path+".state must contain scalar values");
    if (partial) check(Object.keys(s.state || {}).length + Object.keys(s.action || {}).length > 0, path+" must include a predicate");
  }
  function trace(seq,path) {
    check(Array.isArray(seq) && seq.length <= 256, path+" must be an array of at most 256 steps");
    seq.forEach((s,i)=>step(s,path+"["+i+"]"));
  }
  function validate(input) {
    fields(input,["version","title","reference","candidates","milestones"],"bundle");
    check(input.version===1 && typeof input.title==="string" && input.title.trim(), "Provide version 1 and a title");
    trace(input.reference,"reference");
    check(Array.isArray(input.candidates) && input.candidates.length && input.candidates.length<=16,"Provide 1–16 candidates");
    const candidateIds=new Set();
    for(const c of input.candidates) {
      fields(c,["id","label","steps"],"candidate");
      check(typeof c.id==="string" && c.id && !candidateIds.has(c.id),"Candidate IDs must be unique, nonempty strings");
      candidateIds.add(c.id);
      if(has(c,"label")) check(typeof c.label==="string","Candidate label must be text");
      trace(c.steps,c.id+".steps");
    }
    check(Array.isArray(input.milestones) && input.milestones.length>=1 && input.milestones.length<=64,"Provide 1–64 milestones");
    const byId=new Map();
    for(const m of input.milestones) {
      fields(m,["id","label","after","match"],"milestone");
      check(typeof m.id==="string" && m.id && !byId.has(m.id),"Milestone IDs must be unique, nonempty strings");
      check(!has(m,"label") || typeof m.label==="string","Milestone label must be text");
      check(!has(m,"after") || Array.isArray(m.after) && m.after.every(i=>typeof i==="string") && new Set(m.after).size===m.after.length,"after must list distinct milestone IDs");
      step(m.match,m.id+".match",true);
      byId.set(m.id,m);
    }
    const visiting=new Set(), done=new Set();
    function visit(id) {
      check(byId.has(id),"Unknown prerequisite: "+id);
      check(!visiting.has(id),"Cyclic milestone dependency: "+id);
      if(done.has(id)) return;
      visiting.add(id);
      for(const parent of byId.get(id).after || []) visit(parent);
      visiting.delete(id); done.add(id);
    }
    for(const id of byId.keys()) visit(id);
  }
  // Gap cost is one. A different action class is a complete substitution.
  function difference(a,b,explain) {
    if(a.type!==b.type) return explain ? ["action type changed"] : 1;
    let cost=0;
    const notes=explain ? [] : null;
    if(a.target!==b.target) { cost+=0.45; if(notes) notes.push("target changed"); }
    if(a.value!==b.value) { cost+=0.30; if(notes) notes.push("value changed"); }
    if(has(a,"x") && has(b,"x")) {
      const distance=Math.hypot(a.x-b.x,a.y-b.y)/Math.SQRT2;
      cost+=0.25*distance;
      if(notes && distance>0) notes.push("pointer moved "+round(distance*100)+"% of viewport diagonal");
    } else if(has(a,"x")!==has(b,"x")) { cost+=0.25; if(notes) notes.push("position missing on one side"); }
    return notes || cost;
  }
  function align(reference,candidate) {
    const width=candidate.length+1;
    const back=new Uint8Array((reference.length+1)*width);
    let prev=Float64Array.from({length:width},(_,j)=>j), curr=new Float64Array(width);
    for(let j=1;j<width;j++) back[j]=2;
    for(let i=1;i<=reference.length;i++) {
      curr[0]=i; back[i*width]=1;
      for(let j=1;j<width;j++) {
        const pair=prev[j-1]+difference(reference[i-1].action,candidate[j-1].action,false);
        const drop=prev[j]+1, extra=curr[j-1]+1;
        const best=Math.min(pair,drop,extra);
        curr[j]=best; back[i*width+j]=pair===best ? 0 : drop===best ? 1 : 2;
      }
      [prev,curr]=[curr,prev];
    }
    let i=reference.length, j=candidate.length;
    const distance=prev[j], operations=[];
    while(i || j) {
      const move=back[i*width+j];
      if(move===1) operations.push({kind:"missing",reference:i--,candidate:null,cost:1,reasons:["reference action omitted"]});
      else if(move===2) operations.push({kind:"extra",reference:null,candidate:j--,cost:1,reasons:["additional candidate action"]});
      else {
        const a=reference[i-1].action,b=candidate[j-1].action;
        const cost=difference(a,b,false);
        operations.push({kind:cost===0?"match":"change",reference:i--,candidate:j--,cost:round(cost),reasons:difference(a,b,true)});
      }
    }
    const scale=Math.max(reference.length,candidate.length);
    return {distance:round(distance),similarity:scale?round(1-distance/scale):1,operations:operations.reverse()};
  }
  function matches(s,predicate) {
    for(const group of Object.keys(predicate))
      for(const [key,value] of Object.entries(predicate[group]))
        if(!s[group] || !has(s[group],key) || s[group][key]!==value) return false;
    return true;
  }
  function assess(milestones,steps) {
    const reached=new Map(), observed=new Map();
    steps.forEach((s,index)=>{
      const now=[];
      for(const m of milestones) {
        if(reached.has(m.id) || !matches(s,m.match)) continue;
        if(!observed.has(m.id)) observed.set(m.id,index+1);
        if((m.after || []).every(parent=>reached.has(parent))) now.push(m.id);
      }
      // Commit together: evidence at one step cannot satisfy a strict predecessor.
      for(const id of now) reached.set(id,index+1);
    });
    return milestones.map(m=>({id:m.id,label:m.label || m.id,after:m.after || [],
      status:reached.has(m.id)?"met":observed.has(m.id)?"out-of-order":"unseen",
      step:reached.get(m.id) ?? null, firstEvidence:observed.get(m.id) ?? null}));
  }
  function evaluate(input) {
    validate(input);
    const runs=input.candidates.map(c=>{
      const milestones=assess(input.milestones,c.steps);
      const met=milestones.filter(m=>m.status==="met").length;
      return {id:c.id,label:c.label || c.id,steps:c.steps.length,complete:met===milestones.length,
        coverage:round(met/milestones.length),milestones,alignment:align(input.reference,c.steps)};
    });
    const mean=fn=>round(runs.reduce((sum,r)=>sum+fn(r),0)/runs.length);
    const referenceMilestones=assess(input.milestones,input.reference);
    return {version:1,title:input.title,referenceMilestones,runs,summary:{count:runs.length,completed:runs.filter(r=>r.complete).length,
      meanCoverage:mean(r=>r.coverage),meanSimilarity:mean(r=>r.alignment.similarity),
      milestones:input.milestones.map((m,i)=>({id:m.id,met:runs.filter(r=>r.milestones[i].status==="met").length}))}};
  }
  return {evaluate};
})();
if(typeof module!=="undefined" && module.exports) module.exports=TrajectoryLens;
else globalThis.TrajectoryLens=TrajectoryLens;

