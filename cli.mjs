import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import core from "./core.js";

try {
  const {values,positionals}=parseArgs({allowPositionals:true, options:{out:{type:"string"},help:{type:"boolean",short:"h"}}});
  if (values.help) console.log("node cli.mjs <bundle.json> [--out report.json]");
  else {
    if(positionals.length!==1) throw new Error("Expected one input file. See --help.");
    const input=await readFile(positionals[0],"utf8");
    const report=JSON.stringify(core.evaluate(JSON.parse(input.replace(/^\uFEFF/,""))),null,2)+"\n";
    if(values.out) await writeFile(values.out,report,{flag:"wx"});
    else process.stdout.write(report);
  }
} catch(error) { console.error(error.message); process.exitCode=1; }

