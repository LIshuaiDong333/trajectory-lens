const {test}=require("node:test");
const assert=require("node:assert/strict");
const {evaluate}=require("./core.js");
const fixtures=require("./fixtures.js");
const {evidenceBlackout}=require("./core.js");
const action=(type,target,x,y)=>({action:{type,target,...(x===undefined?{}:{x,y})}});
const wait=()=>({action:{type:"wait"}});
const base=(reference,steps,milestones=[{id:"w",match:{action:{type:"wait"}}}])=>({version:1,title:"Example",reference,milestones,candidates:[{id:"a",steps}]});
const run=(reference,steps,goals)=>evaluate(base(reference,steps,goals)).runs[0];
test("minimum telemetry outage retains actions and all equally short windows",()=>{
  const recording=require("./examples/playwright/comparison.json");
  const answer=evidenceBlackout(recording,"detour","approve");
  assert.equal(answer.length,1);
  assert.deepEqual(answer.windows.map(w=>[w.start,w.end,w.lost[0].status]),
    [[3,3,"out-of-order"],[4,4,"out-of-order"],[5,5,"unseen"]]);
  assert.equal(evidenceBlackout(base([], [wait()]),"a","w").status,"survives");
  assert.equal(evidenceBlackout(base([], []),"a","w").status,"already-unmet");
});
test("shortest outage agrees with exhaustive frame deletion on repeated and mixed evidence",()=>{
  const milestones=[
    {id:"seen",match:{state:{ready:true}}},
    {id:"later",after:["seen"],match:{action:{type:"wait"}}},
    {id:"signed",after:["later"],match:{action:{type:"wait"},state:{ready:true}}}
  ];
  for(const pattern of ["111111","001101","100001","010010","000000"]){
    const steps=[...pattern].map(value=>({...wait(),state:{ready:value==="1"}}));
    const input=base([],steps,milestones);
    for(const {id,status} of evaluate(input).runs[0].milestones) {
      const result=evidenceBlackout(input,"a",id);
      if(status!=="met"){assert.equal(result.status,"already-unmet");continue;}
      let shortest=Infinity, windows=[];
      for(let begin=0;begin<steps.length;begin++)for(let end=begin;end<steps.length;end++) {
        const masked=steps.map((s,i)=>i>=begin&&i<=end?{action:s.action}:s);
        if(evaluate(base([],masked,milestones)).runs[0].milestones.find(m=>m.id===id).status==="met")continue;
        const width=end-begin+1;
        if(width<shortest){shortest=width;windows=[];}
        if(width===shortest)windows.push([begin+1,end+1]);
      }
      assert.deepEqual(result.windows.map(w=>[w.start,w.end]),windows);
      assert.equal(result.length,Number.isFinite(shortest)?shortest:null);
    }
  }
});
test("an exact match has zero distance and one evidence step",()=>{
  const r=run([wait()],[wait()]);assert.equal(r.alignment.distance,0);assert.equal(r.alignment.similarity,1);assert.equal(r.milestones[0].step,1);
});
test("one extra interior step aligns between two matches",()=>{
  const t=action("click","next");
  const r=run([t,wait()],[t,action("key","x"),wait()]);
  assert.deepEqual(r.alignment.operations.map(x=>x.kind),["match","extra","match"]);assert.equal(r.alignment.distance,1);
});
test("empty sides reconstruct their full gap scripts",()=>{
  assert.deepEqual(run([wait(),wait()],[]).alignment.operations.map(x=>x.reference),[1,2]);
  assert.equal(run([],[wait()]).alignment.operations[0].kind,"extra");
  assert.equal(run([],[]).alignment.similarity,1);assert.deepEqual(run([],[]).alignment.operations,[]);
});
test("target, payload and normalized coordinates have separate weights",()=>{
  const a=action("click","a",0,0), b=action("click","b",1,1);
  b.action.value="yes";
  const r=run([a],[b]);assert.equal(r.alignment.distance,1);assert.equal(r.alignment.operations[0].reasons.length,3);
  assert.equal(run([a],[action("click","a")]).alignment.distance,.25);
  assert.equal(run([a],[action("click","a",.5,.5)]).alignment.distance,.125);
  assert.equal(run([a],[wait()]).alignment.distance,1);
});
test("strict dependencies reject same-step and out-of-order evidence, allowing a later retry",()=>{
  const goals=[{id:"finish",after:["start"],match:{state:{saved:true}}},{id:"start",match:{state:{open:true}}}];
  const both={...wait(),state:{saved:true,open:true}};
  assert.equal(run([],[both],goals).milestones[0].status,"out-of-order");
  const r=run([],[both,both],goals);assert.equal(r.milestones[0].step,2);assert.equal(r.milestones[0].firstEvidence,1);
});
test("action and state predicates must hold at one observation",()=>{
  const g=[{id:"goal",match:{action:{type:"click"},state:{done:true}}}];
  assert.equal(run([],[{...wait(),state:{done:true}},action("click","x")],g).coverage,0);
});
test("distinct parents may occur in either order",()=>{
  const result=evaluate(fixtures[0]);assert.equal(result.runs[1].complete,true);assert.equal(result.runs[2].complete,false);
  assert.equal(result.summary.completed,2);assert.equal(result.summary.milestones.find(m=>m.id==="save").met,2);
});
test("reaching goals and following the reference are separate measurements",()=>{
  const b=base([wait()],[{...wait(),state:{done:false}}],[{id:"g",match:{state:{done:true}}}]);
  assert.equal(evaluate(b).runs[0].alignment.similarity,1);assert.equal(evaluate(b).runs[0].complete,false);
});
test("schema validates malformed coordinates, action types, state and empty predicates",()=>{
  for(const s of [{action:{type:"click",x:0}},action("click","x",1.01,0),{action:{type:"other"}},{...wait(),state:{a:{}}}])
    assert.throws(()=>run([],[s]));
  assert.throws(()=>run([],[],[{id:"a",match:{action:{}}}]),/predicate/);
  assert.throws(()=>run([],[],[{id:"a",match:{state:{},acton:{type:"click"}}}]),/unknown field/);
});
test("schema rejects cycles, duplicates and missing dependencies",()=>{
  const g=(id,after=[])=>({id,after,match:{action:{type:"wait"}}});
  for (const goals of [[g("a",["b"]),g("b",["a"])],[g("a"),g("a")],[g("a",["absent"])]]) assert.throws(()=>run([],[],goals));
  const b=base([],[]);b.candidates.push(b.candidates[0]);assert.throws(()=>evaluate(b),/unique/);
});
test("bounds and prototype-looking state fields are handled explicitly",()=>{
  assert.throws(()=>run(Array(257).fill(wait()),[]),/256/);
  const g=[{id:"x",match:{state:JSON.parse('{"constructor":"value"}')}}];
  assert.equal(run([],[{...wait(),state:{}}],g).complete,false);
});
test("all fixture bundles have deterministic bounded metrics and complete edit scripts",()=>{
  for(const b of fixtures) {
    const r=evaluate(b);assert.deepEqual(r,evaluate(b));
    r.runs.forEach((v,k)=>{
      assert.ok(v.alignment.similarity>=0 && v.alignment.similarity<=1);
      assert.deepEqual(v.alignment.operations.map(o=>o.reference).filter(Boolean),b.reference.map((_,i)=>i+1));
      assert.deepEqual(v.alignment.operations.map(o=>o.candidate).filter(Boolean),b.candidates[k].steps.map((_,i)=>i+1));
    });
  }
});
test("DP agrees with a brute-force edit-path oracle on short categorical traces",()=>{
  const oracle=(a,b)=> !a.length || !b.length ? a.length+b.length : Math.min(oracle(a.slice(1),b)+1,oracle(a,b.slice(1))+1,oracle(a.slice(1),b.slice(1))+(a[0]===b[0]?0:1));
  const words=["","W","K","WK","WWK","KWK","KWWK"];
  const seq=s=>[...s].map(c=>c==="W"?wait():{action:{type:"key",value:"Enter"}});
  for(const a of words)for(const b of words)assert.equal(run(seq(a),seq(b)).alignment.distance,oracle(a,b));
});

