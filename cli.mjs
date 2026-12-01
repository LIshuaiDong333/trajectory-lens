import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import core from "./core.js";

try {
  const {values,positionals}=parseArgs({allowPositionals:true, options:{out:{type:"string"},candidate:{type:"string"},goal:{type:"string"},help:{type:"boolean",short:"h"}}});
  if (values.help) console.log("node cli.mjs <bundle.json> [--candidate run-id --goal milestone-id] [--out report.json]");
  else {
    if(positionals.length!==1) throw new Error("Expected one input file. See --help.");
    const input=await readFile(positionals[0],"utf8");
    if ((values.candidate===undefined)!==(values.goal===undefined)) throw new Error("Supply both --candidate and --goal for a blackout audit.");
    const bundle=JSON.parse(input.replace(/^\uFEFF/,""));
    const result=values.candidate===undefined?core.evaluate(bundle):core.evidenceBlackout(bundle,values.candidate,values.goal);
    const report=JSON.stringify(result,null,2)+"\n";
    if(values.out) await writeFile(values.out,report,{flag:"wx"});
    else process.stdout.write(report);
  }
} catch(error) { console.error(error.message); process.exitCode=1; }

