from pathlib import Path
import json,statistics,collections
root=Path(__file__).resolve().parent
out=root.parents[1]/'dist/title-retrieval'
review=json.loads((root/'review-decoded.json').read_text())
corpus=json.loads((out/'titles.json').read_text())
results=json.loads((out/'results.json').read_text())
titles=[t['text'] for g in corpus['groups'] for t in g['titles']]
openings=collections.Counter(t.split()[0].lower() for t in titles)
review['diversity']={'wordCounts':dict(collections.Counter(len(t.split()) for t in titles)),'openingWords':openings.most_common(15),'articleOpeningFraction':sum(openings[x] for x in ['a','an','the'])/len(titles),'uniqueFirstTitles':{m:len(set(r[m]['titles'][0]['text'] for r in results['rows'])) for m in ['features','embedding','random']},'uniqueFirstSources':{m:len(set(r[m]['titles'][0]['sourceSeed'] for r in results['rows'])) for m in ['features','embedding','random']}}
review['findings']=[
'Image embeddings are the stronger starting point in this experiment. In a method-blinded assistant review, 31 of 48 first titles had a clear visual connection (fit ≥ 2/3), versus 14 for fixed features and 15 for random-source selection. Embeddings won 27 direct comparisons, lost 4 and tied 17. These are subjective judgments from one reviewer and one deterministic title choice per image, not independent human validation.',
'The practical GPU cost was modest: about 53 ms median per query, versus 1.7 ms for fixed features, on this Mac’s integrated GPU. A single vision encoder replaces the multi-stage text-generating VLM. The first observed GPU load took 11.3 seconds and the fp16 model file is about 186 MB. Model-free retrieval is faster, but this fixed descriptor did not produce a persuasive quality advantage over the random control.',
'Embeddings more often preserved organizing structure: folded planes matched folded planes, crossed rings matched crossed rings, and dotted concentric circles matched a ripple-like source. Examples include “An Ordinary Sheet Transformed,” “The Light Survives Division,” and “The Pond Doesn’t Keep Secrets.” Fixed features sometimes favored a similar color or brightness distribution while missing geometry.',
'The embedding method still produced 17 weak or unsupported first titles. Its red-sphere match to a pale pink gradient is a clear failure: neither the source nor “One More Night Unsure” preserves the sphere’s dominant structure. A large title bank cannot repair a poor visual match, and a good source match does not guarantee that every attached poetic phrase transfers.',
f'The database contains {len(titles):,} unique complete titles, but its effective visual coverage is 96 exemplars. {review["diversity"]["articleOpeningFraction"]:.0%} begin with “A,” “An,” or “The.” Exact deduplication therefore does not eliminate stylistic repetition. Expand visually distinct exemplars and refine weak title associations before adding a clause grammar.',
'Recommendation: use precomputed image embeddings plus the complete-title bank for the next gallery trial, with fixed features available as a lightweight fallback. Keep the main gallery unchanged until you have reviewed these matches. No quality claim extends to every handcrafted descriptor, every embedding model, or personalized outputs outside this sample.'
]
if results['runtime'].get('wasm'):
 cpu=results['runtime']['wasm']; agreement=results['runtime']['precisionAgreement']
 review['findings'].insert(2,f"The CPU/WASM q8 configuration took {cpu['total']['median']/1000:.2f} seconds median per query and selected the same first source as GPU fp16 on only {agreement['top1']:.0%} of test images. Its results were not separately rated. The favorable quality assessment belongs to the GPU fp16 configuration; the CPU path needs further validation, and its vectors must not be substituted into the supplied GPU index.")
(out/'review.json').write_text(json.dumps(review,indent=2))
print(json.dumps(review['diversity'],indent=2))
