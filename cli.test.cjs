const test=require("node:test");
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {mkdtempSync,readFileSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {evaluate}=require("./core.js");
const baseline=require("./examples/report-export.json");
const fixtures=require("./fixtures.js");

function cli(...args) {
  return spawnSync(process.execPath,[join(__dirname,"cli.mjs"),...args],{encoding:"utf8"});
}
const input=join(__dirname,"examples","report-export.json");
test("checked-in JSON stays byte-semantically identical to the browser's example",()=>{
  assert.deepEqual(baseline,fixtures[0]);
});
test("CLI emits the browser evaluator's JSON report",()=>{
  const p=cli(input);assert.equal(p.status,0,p.stderr);assert.deepEqual(JSON.parse(p.stdout),evaluate(baseline));
});
test("CLI writes a new file and protects an existing report",()=>{
  const temp=mkdtempSync(join(tmpdir(),"trajectory-lens-")),out=join(temp,"report.json");
  try {
    assert.equal(cli(input,"--out",out).status,0);
    const first=readFileSync(out,"utf8");assert.deepEqual(JSON.parse(first),evaluate(baseline));
    assert.notEqual(cli(input,"--out",out).status,0);assert.equal(readFileSync(out,"utf8"),first);
  } finally {rmSync(temp,{recursive:true,force:true});}
});
test("invalid input has an actionable error and a nonzero exit status",()=>{
  const p=cli(join(__dirname,"core.js"));assert.notEqual(p.status,0);assert.ok(p.stderr.length>0);assert.equal(p.stdout,"");
});

