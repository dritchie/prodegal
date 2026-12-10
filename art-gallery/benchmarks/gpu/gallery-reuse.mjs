// Build an isolated, reproducible before/after harness without changing the repo.
import {mkdtempSync,mkdirSync,cpSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../../..');
const baseline=process.argv[2]??'10965900dbd420efe08ae95198ec4da9b092f5da';
const target=mkdtempSync(join(tmpdir(),'prodegal-reuse-'));
mkdirSync(join(target,'baseline'));mkdirSync(join(target,'after'));
execFileSync('tar',['-x','-C',join(target,'baseline')],{input:execFileSync('git',['archive',baseline,'art-gallery/dist'],{cwd:root,maxBuffer:100*1024*1024})});
renameSync(join(target,'baseline/art-gallery/dist'),join(target,'baseline/dist'));
cpSync(join(root,'art-gallery/dist'),join(target,'after/dist'),{recursive:true});
cpSync(join(here,'gallery-reuse-fixtures.json'),join(target,'fixtures.json'));
cpSync(join(here,'gallery-reuse-worker.js'),join(target,'compare-worker.js'));
cpSync(join(here,'gallery-reuse.html'),join(target,'compare.html'));
writeFileSync(join(target,'serve.py'),`from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  open('results.json','wb').write(self.rfile.read(int(self.headers['Content-Length'])))
  self.send_response(200);self.end_headers()
ThreadingHTTPServer(('127.0.0.1',5188),H).serve_forever()
`);
console.log(`cd ${target}\npython3 serve.py\nOpen http://127.0.0.1:5188/compare.html and click Compare gallery rendering.`);
