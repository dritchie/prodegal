from pathlib import Path
import json,hashlib
root=Path(__file__).resolve().parents[2]/'dist'
source=json.loads((root/'title-text-comparison/inputs.json').read_text())
base='''Write one new title that belongs beside these existing titles.

Preserve their thematic concerns and directness of language. Introduce a new implication or tension rather than restating their subject. Prefer a clear, evocative claim over decorative imagery or an abstract topic label. The title should suggest more than it explains.

Avoid copying an existing title or merely replacing its nouns. Return only the title.'''
contrasts='''

These separate examples illustrate style only, not the subject to write about. Do not copy their wording or import their themes:
- Prefer "The Verdict Survives Its Witness" over "Echoes of Judgment": express a relationship with an implication, rather than naming a topic poetically.
- Prefer "What We Preserve Learns to Confine Us" over "Shadows of Captivity": let a clear reversal carry the tension, rather than adding decorative imagery.
- Prefer "We Become What We Refuse to Release" over "Fragments of Memory": suggest an unresolved claim in natural language, rather than labeling an abstract subject.

Use the existing titles below, not the style examples above, as your thematic reference.'''
rows=[];jobs=[]
for r in source['rows']:
 examples='\n'.join('- '+t for t in r['titles'])
 prompts={a:base+(contrasts if a=='contrasts' else '')+'\n\nExisting titles:\n'+examples for a in ['plain','contrasts']}
 rows.append({'number':r['number'],'prompts':prompts})
 for trial in range(6):
  order=['plain','contrasts'] if (r['number']+trial)%2==0 else ['contrasts','plain']
  for arm in order:
   prompt=prompts[arm];jobs.append({'id':f"{r['number']}/{arm}/{trial}",'number':r['number'],'arm':arm,'trial':trial,'prompt':prompt,'promptSha256':hashlib.sha256(prompt.encode()).hexdigest()})
config={'version':1,'generation':{**source['generation'],'max_new_tokens':64},'trialsPerArm':6,'styleExamples':['The Verdict Survives Its Witness','Echoes of Judgment','What We Preserve Learns to Confine Us','Shadows of Captivity','We Become What We Refuse to Release','Fragments of Memory'],'rows':rows,'jobs':jobs}
(root/'title-style-comparison/inputs.json').write_text(json.dumps(config,indent=2))
