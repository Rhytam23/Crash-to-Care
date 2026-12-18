'use strict';
// Build a private, portable lab that runs offline without Node or an API.
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname,'../public',f),'utf8');
const core = read('detector-core.js');
const engineOnly = read('lab-engine.js');
const engine = core + '\n' + engineOnly; // the worker needs both in one file
const run = read('lab.js').replace("new Worker('lab-engine.js')","new Worker(engineUrl)");
const html = read('lab.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,name)=>'<style>'+read(name)+'</style>')
  .replace(/<nav[\s\S]*?<\/nav>/,'')
  .replace('<script src="detector-core.js"></script><script src="lab-engine.js"></script>',()=>'<script>'+core+'\n'+engineOnly+'</script>')
  .replace('<script src="lab.js"></script>',()=>'<script>const engineUrl=URL.createObjectURL(new Blob(['+
    JSON.stringify(engine)+"],{type:'text/javascript'}));\n"+run+'</script>');
const output = process.argv[2] || 'dist/Simulation-Lab.html';
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html);
console.log('Wrote '+output);
