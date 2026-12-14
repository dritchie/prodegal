from pathlib import Path
import json
root=Path(__file__).resolve().parents[2]/'dist'
original=json.loads((root/'title-text-comparison/inputs.json').read_text())
config={k:original[k] for k in ['generation','device','dtype','thinking']}
config.update(version=1,requestedTitlesPerImage=6,themeGeneration={'max_new_tokens':128,'do_sample':False},rows=[{'number':r['number'],'titles':r['titles']} for r in original['rows']])
config['singleTemplate']='''Write six new titles about the same underlying subject, conflict, or tension as the existing titles below. Each new title should express a distinct implication or perspective within that theme. Use the examples as your guide to tone and phrasing. Use natural English. Avoid copying or lightly rewording an existing title.

Existing titles:
{examples}

Return only the six titles, one per line.'''
config['themeTemplate']='''Describe the shared subject, conflict, or tension of the titles below in one or two plain-language sentences. Be specific about what these titles are saying. Describe their meaning, not their writing style. Do not invent a new title. Return only the description.

Existing titles:
{examples}'''
config['twoTemplate']='''Write six new titles exploring this theme:
{theme}

The existing titles below show the intended tone and phrasing. Each new title should express a distinct implication, conflict, or perspective within this theme. Use natural English. Avoid copying or lightly rewording an existing title.

Existing titles:
{examples}

Return only the six titles, one per line.'''
(root/'title-prompt-comparison/inputs.json').write_text(json.dumps(config,indent=2))
