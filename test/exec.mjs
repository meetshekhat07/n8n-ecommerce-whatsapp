// Shows what each node did in an n8n execution: item count, errors, and (with --json NodeName) its output.
//   node test/exec.mjs <api-key-file> [executionId|latest] [--json "Node name"]
import { readFileSync } from 'node:fs';

const KEY = readFileSync(process.argv[2], 'utf8').trim();
const which = process.argv[3] || 'latest';
const jsonFor = process.argv.indexOf('--json') > 0 ? process.argv[process.argv.indexOf('--json') + 1] : null;
const get = async (p) =>
  (await fetch(`http://localhost:5678/api/v1${p}`, { headers: { 'X-N8N-API-KEY': KEY } })).json();

let id = which;
if (which === 'latest') id = (await get('/executions?limit=1')).data[0].id;
const ex = await get(`/executions/${id}?includeData=true`);
console.log(`Execution ${id}: ${ex.mode} ${ex.status}`);
const runs = ex.data?.resultData?.runData || {};
for (const [name, list] of Object.entries(runs)) {
  for (const run of list) {
    const outs = (run.data?.main || []).map((o) => (o ? o.length : 0));
    const err = run.error ? `  ERROR: ${run.error.message}` : '';
    console.log(`  ${name}: ${outs.join('/')} item(s)${err}`);
    if (name === jsonFor) console.log(JSON.stringify(run.data?.main, null, 1).slice(0, 4000));
  }
}
if (ex.data?.resultData?.error) console.log('Workflow error:', ex.data.resultData.error.message);
