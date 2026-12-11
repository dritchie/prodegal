"""Bundle the frozen balanced candidates and a standalone graph-sampling CLI."""
from pathlib import Path
import json,zipfile,shutil
r=Path('art-gallery/dist/generator-search');old=r/'selected-candidate.zip'
if old.exists() and not (r/'original-selected-candidate.zip').exists():shutil.copy2(old,r/'original-selected-candidate.zip')
selection=json.loads((r/'continuation-selection.json').read_text())
readme='''# Balanced generator candidates

Default: iteration 31, the conservative quality/variety/size balance.
Optional --revision: iteration 48, varied localized reaction seeding.
The recommendation was frozen before the fresh-seed audit. See the report for
measured tradeoffs and all rejected alternatives. These are experimental priors,
not the live gallery default or a claim of globally optimal aesthetics.

Run with Node.js (ES modules; no package installation):

    node sample.mjs 820001 > artwork.json
    node sample.mjs 820001 --revision > revised-artwork.json

The sampler uses no image model, network, or personal preferences at runtime.
Import the resulting program into ProDeGal's graph viewer. All nodes are existing
language nodes. Aesthetic-model training/scoring is only part of offline search.

Configurations and the normalization constants are frozen. Selection metadata
contains source/configuration SHA-256 hashes for reproducibility.
'''
cli='''import fs from 'node:fs';
import {sampleCandidate as balanced} from './source/sampler-v5.mjs';
import {sampleCandidate as revised} from './source/sampler-v6.mjs';
const revision=process.argv.includes('--revision'),seed=Number(process.argv[2]??820001);
if(!Number.isInteger(seed))throw Error('Expected integer seed');
const config=JSON.parse(fs.readFileSync(new URL(revision?'./configs/48.json':'./configs/31.json',import.meta.url)));
const norm=JSON.parse(fs.readFileSync(new URL('./normalization.json',import.meta.url)));
const selected=(revision?revised:balanced)(seed,config,norm);
process.stdout.write(JSON.stringify({format:'prodegal-program',version:2,title:'Balanced generator '+seed,genome:selected.genome})+'\\n');
'''
with zipfile.ZipFile(old,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 z.writestr('README.md',readme);z.writestr('package.json','{"type":"module"}');z.writestr('sample.mjs',cli)
 for p in (r/'source').rglob('*'):
  if p.is_file():z.write(p,str(p.relative_to(r)))
 for name in ['normalization.json','continuation-selection.json']:z.write(r/name,name)
 for c in selection['candidates']:z.write(r/'iterations'/str(c['selectedIteration'])/'config.json',f"configs/{c['selectedIteration']}.json")
print(old)
