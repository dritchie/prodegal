"""Build an independent report with compact previews and replayable configs."""
from mix import *
from search_policy import check_recipe, check_graph
from functools import lru_cache
from stage_style import stage
import report_window
import zipfile,hashlib
dest=root/'style-data'
notes={
84:'Control. Flow dominates the upper tail.',
85:'Substituting hatching and contours halves Flow use, but leaves thin, dark marks.',
86:'Curl adds fine detail to textures. Marbling becomes repetitive when used everywhere.',
87:'Wider, higher-contrast lines recover fine details without adding nodes.',
88:'Replacing all textures with graphic marks creates dark surfaces and loses separation.',
89:'Ridges and terraces add depth. Some reliefs still collapse to flat fields.',
90:'Twisting or displacing textures retains smooth bands, but several still look blurred.',
91:'Bolder marks plus curled texture. More distinct line work, with repeated marbling.',
92:'Highest eligible development utility among 48 mixes. Half of relief draws also test ridges or terraces.',
93:'Independent control. Same generator as 84 on a fresh block of seeds.',
94:'Frozen recipe 92, evaluated on the same fresh seeds as 93.',
95:'Bending and adding contours to relief raised cost more than quality.',
96:'Replacing tonal and atmospheric work removed two styles. Rejected despite the score gain.',
97:'Apply the graphic adjustment to 80% and texture curl to 50%. Development block.',
98:'Same reduced rates on the first audit block. These seeds informed the adjustment.',
99:'Independent control on a third block of 512 seeds.',
100:'Frozen reduced rates. This block was reserved after comparing the first two.'}
notes.update({
101:'Fine lines add detail, but the softest shapes remain diffuse.',
102:'Curl increases detail and score, with repeated smoke-like textures.',
103:'Additional relief reduces the range of operations.',
104:'Lower contrast flattens relief and reduces the score.',
105:'Incised lines add texture but reduce image and operation diversity.',
106:'Self-warp adds irregular edges with a single new node.',
107:'Distortion of existing relief did not justify the extra nodes.',
108:'Stronger shadows reduced color separation without a clear gain.',
109:'Best eligible mixture on development seeds. Compare with 97.',
110:'Reproduction of recipe 100 on independent seeds.',
112:'Bloom added cost without a reliable gain.',
113:'Wider line spacing showed a small uncertain gain.',
111:'Selected mixture on independent seeds. Compare with 110.'})
notes.update({
114:'Fresh independent control. The same generator as 111 with redundant composites removed.',
115:'Iteration 109 development renders with node counts recalculated after composite pruning.',
116:'Distance gradients continue the shapes of sparse marks out into the background.',
117:'Fine noise fills empty areas but produces more interchangeable textures.',
118:'Extra texture gives some clouds depth but does little for the weakest gradients.',
119:'Warping the distance field softens the transition around branches and fracture lines.',
120:'Distortion makes rings less regular. The gain after costs is uncertain.',
121:'Stepped gradients give sparse shapes repeated outlines and reduce graph separation.',
122:'Warping the remaining soft fields failed to cover its cost.',
123:'Replacing the foreground lost much of the line work and failed to cover graph costs.',
124:'Ring offsets gained little after costs. The interval included zero.',
125:'Warped distance gradients add depth around sparse forms. Some dark fields remain nearly blank. Compare with 114 on the same seeds.'})
notes.update({
126:'Broad contour lines separate shapes but sometimes obscure the centers.',
127:'Tighter lines merge into gray patches at preview size.',
128:'More open crosshatching reveals underlying shapes.',
129:'Dense hatching loses line separation and lowers the mean.',
130:'More centers leave a flat reaction sample unresolved.',
131:'Fewer, broader centers recover detail in a previously flat field.',
132:'Side lighting reveals texture but turns too many smooth treatments into relief.',
133:'Higher lighting also fails the rendering style diversity constraint.',
134:'Shallow wave lighting flattens some ridges.',
135:'Steeper wave lighting creates hard highlights without a clear gain.',
136:'Broader reaction centers also improve the second block. Ten graphs were eligible.',
137:'Open hatching preserves the reaction adjustment on development seeds.',
138:'Open hatching and broader reaction centers. Compare with 125 for the combined change and 136 for hatching alone.',
139:'A slower carrier separates Gabor forms at several scales.',
140:'A fast carrier produces densely packed lines and grain.',
145:'Larger shapes give a few designs stronger centers.',
146:'Smaller shapes repeat outlines and lose separation.'})
notes.update({
141:'Fewer vortices simplify some swirls without a reliable gain.',
142:'More vortices change local folds but leave diffuse fields soft.',
143:'Fewer drops sometimes leave large dark areas.',
144:'More drops often create a uniform granular texture.',
147:'Weak modulation leaves broad bands and some flat gradients.',
148:'Stronger modulation interrupts regular bands but the paired interval still includes zero.',
149:'The lower Gabor frequency did not repeat its gain on the second block.',
150:'Larger shapes looked promising, but only five second-block draws changed and the interval includes zero.'})
notes.update({
151:'Fluid displacement breaks up repeated cells, but some soft fields stay blurred.',
152:'Fluid mixed into the field obscures the original forms and costs extra nodes.',
153:'Reusing the field for relief gives contour drawings depth, but reduces operation diversity too much at full rate.',
154:'Translucent contour masks add shading, at a higher node cost.',
155:'Half-rate relief grounds preserve more of the original graphic treatments.',
156:'The reduced rate repeats the improvement on the second block without extra nodes.',
157:'Bright iridescence overwhelms the hatching.',
158:'The displaced ground also washes out fine hatching.',
159:'Advection adds little definition to the softest fields.',
160:'Iridescent luminance adds fine transitions but its gain is uncertain.',
161:'Differences from a self-warped copy give waves and cells depth. Gyroids often become busy.',
162:'The added lattice competes with the original ridges.',
163:'Advection makes some highlights more dramatic but adds too much cost.',
164:'A second luminance path costs more than the score gain.',
165:'Self-warp differences reveal fine multiscale structure, but also produce some dark grain.',
167:'The benefit of treating all three regular families is uncertain on the second block.',
168:'Restrict the difference to waves and cells, leaving gyroid relief alone.',
169:'The same two-family rule improved scores on the second block.',
170:'Omit normalization to save one node on changed graphs with almost identical scores.',
171:'Folding differences into ridges emphasizes highlights on the development block.',
172:'Cell displacement fragments gyroid patterns and adds cost.',
173:'Subtracting a cell-displaced copy also fails to earn its cost.',
174:'Thin outlines are visible on some gradients but often get lost in the surrounding haze.',
175:'Displacement around outlines produces some attractive edges but leaves others diffuse.',
176:'Warped hatching adds detail but sometimes breaks the underlying forms.',
180:'Removing normalization again preserves the mean within 0.001 points while saving a node per changed draw.',
181:'The extra fold did not establish a repeatable gain.'})
notes.update({
166:'A warped gyroid competes with irregular textures and increases graph size.',
177:'Mixing hatching with a displaced copy produces finer interleaved lines.',
178:'Ridge noise interrupts some circular outlines and adds fine facets.',
179:'Subtracting the displaced rings can produce harsh outlines or washed-out fields.',
182:'Strong improvement on irregular textures, but image separation falls below the floor relative to 137.',
183:'Texture differences also score higher on the replication block. Some shadows are too dark.',
184:'A search over 15 source groups retained the difference edit on terrain, ridges, Gabor, fluid, physarum and deposition.',
185:'The selected texture groups repeat the improvement on the second block.',
186:'Braided hatching preserves the original forms while adding depth on the replication block.',
187:'Displaced rings improved the point estimate but the interval crosses zero.',
188:'Combine the contour ground, self-warp differences and braided hatching. Compare with 137.',
189:'Combined recipe on the second 512 seeds. Compare with 138. Some dark and grainy textures remain.'})
notes.update({
190:'Blending differences into soft fields reveals boundaries without obscuring the palette.',
191:'Folding the differences pushes highlights into darker fields. Some haze becomes metallic.',
192:'Inversion washes out texture and sharply lowers the score.',
193:'Restoring original tone softens contrasts and loses much of the detail.',
194:'Short offsets flatten wave relief.',
195:'Long offsets break up highlights on the development block.',
196:'Subtracting relief from rough terrain adds grain to already busy surfaces.',
197:'Partial subtraction still costs more than it earns.',
198:'Blending displaced masks adds a second line weight to the remaining flat contours.',
199:'Contour subtraction creates fine breaks but can obscure forms.',
200:'The soft blend also improves the second block.',
201:'Blended contours repeat the improvement while retaining distinct outlines.',
202:'The long offset does not repeat its development gain reliably.',
203:'The benefit of subtracting contour masks is uncertain on the second block.',
204:'The ridge fold gains more than the soft blend but some of the original softness is lost.',
205:'Combine the ridge fold and contour blend with the earlier structure changes. Compare with 137.',
206:'Combined recipe on the second block. Compare with 138 for the full effect.'})
notes.update({
207:'Displacing rings with ridges fragments edges without a net gain.',
208:'Scraped rings preserve some soft edges but gains are uncertain.',
209:'Fine displacement adds surface grain without a clear improvement.',
210:'Fine noise leaves some reliefs looking like simple concentric circles.',
211:'Self-warp differences improve scores but reduce image separation too far.',
212:'Folded differences give wave textures depth. Check the variety loss in 218.',
213:'Cell differences add structure and dark shadows. Compare with 219.',
214:'Folded cell differences are visually similar but the development gain is uncertain.',
215:'Fluid displacement adds detail to organic relief. Compare with 217.',
216:'Fine noise helps a few highlights without a reliable gain.',
217:'The organic relief improvement did not repeat reliably.',
218:'Mean above 60, with only 92.8% of the image separation of 138.',
219:'Above 60, but darker cell textures leave 94.5% of the image separation of 138.',
220:'Relief-like folds repeat across cell textures. Image separation is below the 95% floor.'})
notes.update({
221:'Adding grain to radial relief has an uncertain benefit on its own.',
222:'Development winner among 243 combinations of the final five rounds.',
223:'Mean above 60, but image separation falls to 91.7% of 138. Keep 206.'})
notes.update({
224:'Run 222 with warped-copy blends removed. Fine noise on radial relief and fluid displacement on organic relief. Compare with 155. The 95% paired interval for net gain is +0.062 to +0.265.',
225:'Run 223 with warped-copy blends removed. Compare with 156. The 95% paired interval for net gain is −0.017 to +0.153. A repeatable improvement remains uncertain.'})
notes.update({
226:'One hatch direction per field. One fracture texture also drops a parallel Warp blend. Compare with 155.',
227:'Single-direction hatching on the second block. Compare with 156, including sample 208.'})
notes.update({
228:'The thinnest strokes break up in dark fields and lose continuity.',
229:'Wider strokes hold together but the score change is inconclusive.',
230:'Shallow hatching reads as dots on fine surfaces.',
231:'Steep hatching makes little difference at this scale.',
232:'Offset rings create stronger edge tension, with uncertain gains.',
233:'Broader rings often leave a large empty center.',
234:'Interference creates flowing ribbons, sometimes with conspicuous regular rows. See 242.',
235:'Long waves soften transitions but weaken some silhouettes.',
236:'A lower carrier smooths noisy fields into broad pools.',
237:'Sparse Gabor contours separate shapes well on this small subset. See 243.',
238:'Ridges emphasize small creases, sometimes at the expense of a soft transition.',
239:'Terraces flatten atmospheric gradients. The score gain does not cover the added option reliably.',
240:'Bending alters the direction of highlights, with little consistent gain.',
241:'Tapering can pinch stripes into abrupt corners.',
242:'Stronger waves score well, but image variety falls below the retention floor.',
243:'The sparse carrier loses fine structure and the earlier gain disappears.',
244:'A smaller radial accent keeps flowing stripes more legible.',
245:'The middle amplitude adds variation to stripe spacing without adding a second layer.',
246:'The subtle accent holds up on the second block, though several patterns barely change.',
247:'Selected against 227. Curves vary the rhythm of parallel bands. Some narrow openings still close up. Image variety stays above the floor.',
248:'Coarser gyroids lose internal structure and blur the repeating forms.',
249:'Finer gyroids crowd the frame and weaken larger shapes.',
250:'Fewer cells give broad, empty patches and fewer points of emphasis.',
251:'More cells give a clearer rhythm in mosaics and relief. See 258.',
252:'Wider shape bands separate cleanly, but some motifs become too simple.',
253:'Dense shape bands fuse at the center of small motifs.',
254:'Bending rings makes the spacing less regular without a clear gain.',
255:'Tapering crowds one side of the ring. The interval crosses zero after library cost.',
256:'A ridge picks out islands of light. Check for busy edges on the second block.',
257:'Terracing leaves hard steps in smooth pigment.',
258:'Selected. More cells create small highlights against broad shadows. Some fields still feel repetitive.',
259:'Shifting terrain toward ridges often trades broad shapes for uniform texture.',
260:'Branches bring finer detail, but some examples become very dark. The gain is uncertain.',
261:'Reaction patterns sharpen edges. Several images lose the large flowing gesture.',
262:'Cells break up repeated grids. A few strong improvements, with losses in quieter compositions.',
263:'Replacing some grainy fields with larger shapes clarifies silhouettes. Check for repeated ring motifs in 268.'})
notes.update({
264:'Joint priors change 419 renders. Flow and terrain become more common. The lower confidence bound still crosses zero. See 269.',
265:'Ridge highlights add sparkle but can overwhelm the silhouette. The earlier advantage does not hold up.',
266:'Some cellular surfaces read clearly, but the batch falls below 95% image variety relative to 226.',
267:'The strongest proxy from four restarts did not beat 264 on measured score. Some images lose sharp contours to soft texture.',
268:'Changing the field prior increases repeated outlines. The interval now includes zero.'})
notes.update({
269:'Broad ripples now recur more often. The score increased and graphs got smaller, but only 92.1% of the image diversity of 227 remained. Keep 258.'})
notes.update({
270:'The first minibatch search finds more high scores, but more nodes absorb most of the average gain. Some fine textures crowd out larger shapes.',
271:'First search, second block. Cleaner edges in some drawings trade off against weaker focal points in soft fields. The small combined gain comes from variety.',
272:'The second search increases image and graph separation. It loses some strong silhouettes and occasional fields flatten almost completely. Extra variety barely offsets lower scores and larger graphs.',
273:'Second search, second block. Stronger light and dark separation in several fields, but more repeated bands. The best combined gain against 258 retains only 94.4% of the image separation of 227. Keep 258.'})
notes.update({
274:'Small changes in cell spacing ease some regularity but leave the softest fields almost unchanged.',
275:'Finer cells break up broad pools of light. Some tight contours crowd each other. See 284 for the matched second block and 285–286 for optimized priors.',
276:'Subtle frequency variation shifts wave crests without reliably improving the forms.',
277:'Wider frequency variation separates some ribbons but creates awkward narrow gaps in others.',
278:'Large masses lose their defining edges. Fine noise often fills an otherwise empty frame.',
279:'Finer terrain gives a little more texture but too often covers the entire image uniformly.',
280:'Broader rings give the center more space. Some compositions lose their rhythm near the edges.',
281:'Tighter rings compete with small marks and reduce image separation.',
282:'Bending a soft field sometimes helps movement but barely changes most gradients.',
283:'Tapering concentrates detail along one edge without enough benefit to justify the extra operation.',
284:'Selected. Finer, variable cells add small highlights and greater variation in contour spacing. Dense ink can still feel crowded. The benefit is modest and specific to cellular fields.'})
notes.update({
287:'Lower concentration washes out a few already soft transitions. Only six programs changed.',
288:'Stronger glaze restores a little contrast but leaves most of these six samples similar.',
289:'Wider line spacing makes some patterns easier to follow but breaks fine outlines elsewhere.',
290:'Closer contours can fill empty shapes with dense hatching. No clear improvement.',
291:'Broader highlights soften sharp edges on curved forms. The effect is subtle and uncertain.',
292:'Very narrow highlights often give curved bands the same glossy finish.',
293:'Changing wave curvature weakens the rhythm of several high-contrast bands.'})
notes.update({
294:'Wider variations in curvature shift some waves toward uniform stripes and others toward pinched bands.',
295:'Fewer cells behind ink open up a few crowded designs. The extra cells in relief bring no clear gain.',
296:'Dense clusters add texture, but light and shadow begin to merge at thumbnail scale.'})
notes.update({
285:'Tuned probabilities increase the score but also the average node count. The development block keeps only 93.5% of the image separation of 226. Some formerly distinct contours disappear.',
286:'A small score increase and a wider mix of operations come at the cost of larger graphs. The combined result is effectively even with 284, so keep the inherited probabilities.'})
notes.update({
297:'Cell boundaries give soft surfaces sharper planes of light. In ink, those same corners can look spiky.',
298:'Fewer sites create broader facets with less intricate edge detail.',
299:'Tile seeds give the simulation a grid, but its rhythm rarely survives the finish.',
300:'Cell walls seed narrow channels that often suppress relief.',
301:'Branch seeds produce uneven growth and little consistent improvement.',
302:'Fracture seeds create strong local cracks without a clear larger shape.',
303:'Cell-guided tiles leave many lines barely visible.',
304:'Opening the grid does little to improve the contrast of the paths.',
305:'Wide, sparse ribbons lose too much fine variation.',
306:'Following the source curl flattens the marks into uniform lines.',
307:'Evenly spaced growth rings flatten the underlying structure.',
308:'Distorting the rings makes them denser and obscures their origin.',
309:'A distance bevel picks out boundaries but adds little hierarchy.',
310:'Strong repeated stripes raise scores at the expense of variety.',
311:'Shading the distance from tile paths gives faint seams depth. Only five examples changed here.',
312:'Repeated bands around the paths are often too dense.',
313:'The opening reads as a detached cutout.',
314:'The sweep hides large regions without framing a clear subject.',
315:'The islands sometimes obscure the strongest feature.',
316:'Grain in valleys muddies the shadows.',
317:'Grain at crests breaks up the highlights.',
318:'Detail along boundaries competes with the underlying forms.',
319:'An independent cellular gradient refracts waves and gyroids into facets. Applying this everywhere loses too much variety.',
320:'The smoother driver also makes too many surfaces look alike.',
321:'Using cell walls throughout falls below the long-term image variety floor.',
322:'Broader facets have a small, uncertain advantage.',
323:'Fine guided lines remain too faint.',
324:'Opening the grid still leaves low contrast.',
325:'Limit facets to textures and relief to protect ink.',
326:'Shaded sources alone still lose too much image variety against 227.',
327:'Half the cellular sources retain the softer, rounder forms.',
328:'Partial use keeps more variety than the style restriction.',
329:'One third coverage gives a subtler change.',
330:'The smaller share preserves variety but has little effect.',
331:'Folds and bevels read well in the second block. Only eight draws changed.',
332:'Boundary stripes still make unrelated subjects look alike.',
333:'Combine partial facets and tile relief on separate source families.',
334:'Both techniques together improve the second block. The tile sample is small.'})
notes.update({
337:'Flow avoids a central shape but loses intricate line spacing.',
338:'Following a contour distance field simplifies the finer marks.',
339:'Irregular breaks give the ink more breathing room, with little score benefit.',
340:'The unmarked margin sometimes cuts important contours short.',
341:'Wave edges leave little recognizable rhythm after reaction.',
342:'Shape edges do not reliably produce a strong focal region.',
343:'Branch distance produces inconsistent structure after simulation.',
344:'Light bands follow the relief but make harsh ridges.',
345:'Bending tile paths has little visual effect.',
346:'Tapering the tiles loses some balance between rows.',
347:'Lighting the refracting surface can break a wave into abrupt blocks.',
348:'The softer driver still produces heavy, segmented highlights.',
349:'Full cellular refraction raises scores but misses the cumulative image variety floor.',
350:'Full noise refraction also reduces image separation too much.',
351:'Use refraction on a seeded quarter of eligible waves and gyroids, alongside tile relief and partial cell boundaries.',
352:'Previous reference. The three edits preserve variety together. Check the occasional abrupt seams in refracted waves.'})
notes.update({
355:'Three steps soften the breaks but flatten the relief and reduce the score.',
356:'Six steps leave angular seams and give up some image variety.',
357:'Large facets interrupt the rhythm of waves with broad planes.',
358:'Small facets recover fine highlights but crowd the waves and reduce variety.',
359:'Slightly thicker paths barely change the folded surface.',
360:'Thicker paths round the folds and lose some definition.',
361:'A seven-cell grid adds smaller turns and highlights. Only five examples changed, so the gain is uncertain.',
362:'At ten cells the overall path gets lost in repeated bright corners.'})
notes.update({
363:'Seven cells improve all eight affected scores on this block. The first block has mixed results, and the extra corners can compete with the main path. Keep this as a comparison.'})
notes.update({
335:'Changing probabilities reshuffles most images. The development gain after cost and variety is essentially zero.',
336:'The second block gains graph variety and score, but some subtle lines become heavy bands. The first block did not confirm a gain.'})
notes.update({
353:'Prior tuning improves development scores, but some forms lose tonal separation. Check the second block.',
354:'The gain reverses and cumulative variety falls below the floor. Dark contour details can disappear. Retain 352.'})
notes.update({
364:'Finer Gabor fibers bring out fine striations but crowd contour drawings and reduce image separation.',
365:'Coarse, turning fibers give noisy surfaces direction. Some contours become blunt and a few smooth gradients turn blotchy.',
366:'Inside the cardioid, Julia silhouettes broaden but often lose their internal detail.',
367:'Outside the cardioid, gaps open in the silhouettes and some fine edges fragment.',
368:'Long sensor arms simplify the trails. Open space increases at the expense of small connections.',
369:'Short sensor arms often leave isolated flecks in large empty regions.',
370:'Lower feed and kill rates sometimes erase nearly the whole pattern at this simulation length.',
371:'Denser reactions add local curls without consistently improving larger shapes.',
372:'Coarse spacing improves two nearly uniform fields but some fine hatching disappears. Only a small combined gain.',
373:'Intermediate spacing preserves finer lines but produces a more similar set of surfaces.',
374:'Some smooth areas develop abrupt patches. The improvement is uncertain on this block.',
375:'More aligned fibers form sweeping strokes, sometimes flattening the grain.',
376:'A shorter envelope gives more distinct tufts and strong relief highlights.',
377:'Broad turns emphasize movement but can swamp the fine strokes.',
378:'Aligned strokes lose separation on this block and produce repeated rows.',
379:'The shorter envelope gives back most of the gain. Several fields look like the same rippled surface.',
380:'The widest turns break several fine patterns into large patches.'})
notes.update({
382:'Reserve coarse fibers for shading and flow. Keep fine contour and hatching paths intact. This choice was made after inspecting both blocks.',
383:'Only five images change. Two previously flat surfaces gain detail, but the combined benefit is small and the result needs fresh seeds.'})
notes.update({
384:'Leave one in four Gabor sources fine to preserve surface variety. The rate was explored on the separate 96-pair Gabor study.',
385:'The mixed spacing keeps a range of scales but only eight images change here. The overall benefit remains uncertain.'})
notes.update({
381:'Tuned probabilities give a small, uncertain gain. Some fine contours are replaced by flat fields and some dark fields gain structure.'})
notes.update({
386:'The tuned prior gives up its development gain. Some formerly clear reliefs become almost uniform fields. Keep the original prior.'})
notes.update({
387:'Larger eddies add movement but reduce image separation.',
388:'Directional dye gives a few plumes a clearer axis. The overall score barely moves.',
389:'Denser growth history buries the silhouettes under repeated strokes.',
390:'Removing growth history and thickening the current line can reveal edges, but some shapes break into dense grain.',
391:'Concentrated pigment edges give a few pools a clearer outline. The effect is small.',
392:'Broad washes reduce detail and make otherwise distinct surfaces look similar.',
393:'Wider octave spacing exaggerates grain at the expense of larger structures.',
394:'Closer octaves give smoother masses but almost no combined gain.',
395:'Tapering the gyroid compresses the edges, interrupting the rhythm of the grid.',
396:'Pinching the grid introduces a strong center that frequently overwhelms the underlying pattern.'})
notes.update({
397:'Bending the grid disrupts regular spacing without adding a clear focus.',
398:'Removing growth history does not replicate the first block’s score increase. The busier marks often crowd the shapes.',
399:'Broad highlights wash out fine relief and lift the dark ground.'})
notes.update({
400:'Narrow highlights exaggerate small bumps and make larger forms harder to read.',
401:'The brighter light flattens some wave surfaces and clips the brightest bands.',
402:'A low light angle reveals folds in some waves but clips edges in others. The development gain is uncertain.',
403:'Concentrated pigment repeats the small mean gain. Many fields still look uniform, and the interval includes zero.'})
notes.update({
404:'Grazing highlights bring out some blue wave folds but leave some cells almost black. Test more diffuse lighting on cells alone.',
405:'With little diffusion the dark patches can swallow fine texture.',
406:'Longer diffusion softens grain and also loses definition.',
407:'Identical to 391. The sampled pigment sources have no velocity field to magnify.',
408:'Faster absorption barely changes the large shapes.',
409:'Smaller drops remain evenly distributed and the images become more alike.',
410:'Extra fill retains some of the shadows but weakens the edge contrast.',
411:'Shallower relief with a wider highlight loses depth.',
412:'Lower light obscures some detail along the far edge.',
413:'Matte highlights leave room to see facets and ridges, with less glare. Some dark facets still merge.',
414:'Harder rim light exaggerates the bright edges.',
415:'Concentrated pigment and grazing light together improve the average but still lose some image variety.',
416:'The second block gains contrast. The low light angle makes some dark waves hard to read.',
417:'The matte treatment also helps the second block, with a smaller effect than in development.',
418:'Apply matte lighting only to cellular reliefs and concentrate pigment edges. These edits affect disjoint sources.',
419:'Matte cells and concentrated pigment gain on both blocks with nearly unchanged variety. Inspect shadows on dark palettes.',
420:'Even less specular light brings little further clarity.'})
notes.update({
421:'A wider highlight gives rounded cells a softer transition into shadow, improving on the matte trial.',
422:'Shallower relief flattens some cell faces.',
423:'Steeper relief separates facets. Deep shadows start to hide some edges.',
424:'More ambient light opens the shadows, with little change to score versus the matte trial.',
425:'The steeper slope also separates facets on the second block.',
426:'Softer highlights keep most of the depth without the sharp white glints.',
427:'Combining the broader highlights and steeper slope adds depth but also large dark regions.',
428:'The additional depth helps here, though some of the smaller facets disappear.',
429:'More fill improves legibility on some cells. A few dark planes remain hard to separate.',
430:'Broad, soft highlights let the color continue across the faces and clarify the edges.',
431:'High fill softens the darkest patches but also reduces contrast in warm colors.',
432:'The stronger slope darkens large regions. Variety gives back some of the score increase.',
433:'Brighter, diffuse light softens edges and reduces the harshness of the shadows.',
434:'The extra fill helps a few cases but does not replicate the larger development gain.'})
notes.update({
435:'Greater depth adds small highlights but begins to harden the outlines.',
436:'At this slope the dark faces can merge, despite the score increase.',
437:'The strongest slope raises the score but makes many facets look metallic and loses image separation.',
438:'Extra ambient light helps retain edges in shadow. Most of the additional gain is uncertain.',
439:'The wider light gives a brighter edge, with little advantage over the softer 430.',
440:'The softer highlights also improve the second block. The brightest blue and green forms have more depth but some dark faces close up.',
441:'Widening the highlights further produces a small gain. Inspect how red and gold highlights bleed together.',
442:'Extra fill rescues some shadow detail with little score change compared with 430.',
443:'The higher specular level creates harsh flecks on some faces.',
444:'Lower lighting obscures portions of the darker planes.',
445:'The steeper version is difficult to distinguish from 430 except in shadow.',
446:'Combine the moderate slope and wide highlights of 430 with the pigment edges from 391. The edits use different sources.',
447:'Selected. Softer cell highlights and stronger pigment edges improve both reused blocks. On 512 fresh seeds the score rose 0.124, with 98.2% of image variety retained. Some dark faces merge.'})
notes.update({
448:'The wider light earns a small further gain over 440 but creates broad areas of glare on pale surfaces.',
449:'Very steep relief scores well, but darker facets become difficult to distinguish.',
450:'Extremely broad light removes the smaller highlights. No reliable improvement over 441.',
451:'A small score increase relative to 441 is uncertain. Some shadows lose their shape.',
452:'Less specular reflection softens the highlights without adding definition.',
453:'Additional fill leaves the combined result close to 441.',
454:'Extra slope and specular light add little over 441 and darken some edges.'})
notes.update({
455:'Giving flat warps and glazes a shaded finish exposes structure but loses some separation between images.',
456:'Ridges sharpen the surfaces. Some folds turn into crowded seams.',
457:'Shading the distance to a contour gives soft glazes a clearer shape. The darkest reliefs can lose color.',
458:'Noise breaks up the regular rings a little, with little overall effect.',
459:'Cellular gradients open geometric folds in five otherwise bare wave surfaces. The sample is small.',
460:'Contour distance changes the spacing of rings but the centers often remain static.',
461:'Shading every deformed color field improves the score but loses too much variety.',
462:'Ridged surfaces crowd the original bands, especially on grainy fields.',
463:'Contour bands flatten the color transitions into repeated stripes.',
464:'Plain relief helps very flat fields but gives up some of their softness.',
465:'Four affected draws support the folded look. A brittle seam can appear where the gradient turns.',
466:'Ridges give several flat fields a readable silhouette but the forms can be heavy.',
467:'The contour-distance treatment replicates. Watch for the occasional metallic highlight on a previously soft gradient.',
468:'Mid-tone paper lowers contrast without improving line clarity.',
469:'Slate adds contrast but many colors turn gray.',
470:'Reversing values preserves some line detail but makes nearly every background dark.',
471:'Closer hatching and contour lines often merge.',
472:'Wider spacing makes intricate edges harder to follow.',
473:'Limit shading to smooth cellular, wave, shape and fluid sources. More texture remains distinct.',
474:'An extra ridge adds complexity for little additional benefit.',
475:'Pruning the second input erases important transitions and texture.',
476:'Keeping only the second input often makes the waves flat.',
477:'Selective shading gives depth to several fields, though a few edges become too sharp.',
478:'The slate score improvement repeats, with a visible loss of chroma.',
479:'Inverting brightness works on several ink images, but produces similar dark grounds.',
480:'Keeping hue in the shadows and ink preserves more color than the neutral slate.',
481:'Carbon ink adds edge contrast but dulls some highlights.',
482:'Broader highlights on high-angle relief open some wave shapes but darken others.',
483:'Giving narrow highlights a wider falloff reduces glare in some reliefs.',
484:'Combine selective relief, contour distance and occasional folded waves. Operation diversity drops slightly.',
485:'The combination replicates, though some shaded forms now look metallic.',
486:'Chromatic paper gives more color separation than slate.',
487:'Darker grounds retain contrast but fill in the finer lines.',
488:'Lower lighting improves the average slightly but darkens shallow forms.',
489:'Wider flow marks obscure fine crossing patterns.',
490:'A fine pen retains bright ground but adds little depth.',
491:'Broadening the sharp highlights alone has almost no average effect here.',
492:'Low lighting across mixed reliefs improves the mean but some shapes lose their shadow detail.',
493:'Mixed reliefs respond less consistently here than on development.',
494:'Changing all eligible light backgrounds scores well but removes too many light drawings.',
495:'Strong scores come with overly dark ink and heavy relief on several samples.',
496:'A bright middle palette stop creates useful highlights in some fields and harsh edges in others.'})
notes.update({
497:'A dark central palette stop inverts the focus of several images and often leaves hard, unrelated edges.',
498:'The pearl ramp washes out the centers of shapes and loses image separation.',
499:'Thin contours lose their rhythm when lines disappear into dark ground.',
500:'Broad ribbons can fill in silhouettes and merge adjacent paths.',
501:'Extra coverage softens the background but diminishes contrast.',
502:'Keep light paper for a seeded quarter of eligible drawings and apply broader lighting to mixed relief. Operation variety is the limiting measure.',
503:'Mixed paper retains bright drawings. Broadening the highlights on mixed relief gives some fields depth but makes a few look overly metallic.',
504:'The one affected stipple drawing gains contrast. There are too few examples to generalize.',
505:'Large dots dissolve the boundaries of the only affected drawing.',
506:'Broader fiber spacing adds structure to several Gabor fields, but some fine fibers disappear.',
507:'The widest spacing makes individual streaks too broad.',
508:'A cellular slope bends the softer fields. Image separation falls without enough score gain to justify the nodes.',
509:'Replacing the source with contour distance reduces the fields to simple bands.',
510:'Terracing introduces a small amount of banding with little benefit.',
511:'Broader fibers on the combined library improve development, but introduce flat patches in several examples.',
512:'The widest fibers exaggerate breaks in the soft ink textures.',
513:'The gain becomes negligible after allowing for variety, with some fine marks lost.',
514:'Wide fibers give up more in variety than they gain on the second block.'})
notes.update({
515:'Small shallow facets break up regularity but reduce image variety across the longer search.',
516:'Gyroid-driven refraction adds regular fine bands that compete with the original folds.',
517:'Flow around the noise contours smears some ridges together.',
518:'Circulating around cells raises scores but too many surfaces develop the same sharp corners.',
519:'The broad application nearly reaches 60 on development. It loses too much image separation.',
520:'This exceeds 60 on replication but fails the long-term image separation floor. The gyroids become especially repetitive.',
521:'Limit the gradient to waves and terrain. Natural spacing in the remaining gyroids helps restore variety.',
522:'Removing gyroids is almost enough to recover the long-term image separation floor, but the result is still just below it.',
523:'Limiting the effect to terrain gives plain texture larger facets while preserving the waves.',
524:'Terrain alone clears the variety floor. Watch for patches that look like broken glass.',
525:'The wave-only treatment gives a subset of regular ripples wider folds.',
526:'Refracting only waves improves the score, with a few sharp breaks in otherwise smooth lines.'})
notes.update({
527:'Varying cell count and travel breaks regular bands, though some surfaces look chipped.',
528:'Rounded cells interrupt broad bands without a clear gain.',
529:'Angular terrain and round waves preserve more separation in development.',
530:'Three steps leave waves largely unchanged and do not repay their node cost.',
531:'Fewer cells leave longer uninterrupted curves, with some loss of fine detail.',
532:'Angular cells reduce cumulative image variety below the floor.',
533:'Even with rounded waves the sharper terrain variant misses the variety floor.',
534:'Broad facets retain open areas and pass the variety checks. Some smooth regions turn abruptly angular.'})
notes.update({
535:'Keep the long contours in waves and interrupt terrain only. Small incremental gain on development.',
536:'Terrain only clears 60 on replication. Preserves the rhythm of waves and more image variety than refracting both.',
537:'Waves alone retain more open terrain but can break continuous stripes.',
538:'A smaller gain on replication. Broken bands remain a visual compromise.'})
notes.update({
539:'Shallow highlights reveal shapes but turn soft noise into stippled metal. Image variety falls too far.',
540:'Folding the height field makes strong seams, often at the expense of smooth color transitions.',
541:'Terraces interrupt gradients with hard ledges and lose visual separation.',
542:'Distance from a threshold as a continuous height surface. Check for empty backgrounds.',
543:'Distance from a thin contour creates a raised channel. Check whether it dominates the composition.',
544:'Plain relief weakens on replication. Low contrast mist loses its atmosphere.',
545:'Applying the ridge everywhere fails the long-term variety test again.',
546:'Stepped shading leaves broad empty plateaus and has little benefit.',
547:'Threshold distance on the second seed block.',
548:'Thin contour distance on the second seed block.',
549:'Restrict shading to branching and bounded shapes. Including reaction fields loses too much variety.',
550:'A modest gain on replication, with no eligible reaction fields here.',
551:'Preserving reaction gradients helps but leaves little margin over the variety floor.',
552:'With no eligible reaction fields this block repeats 550.',
553:'One ridge before shallow lighting picks out silhouettes in branching and bounded forms. Deep shadows can conceal fine branches.',
554:'The same selective ridge on replication. Stronger boundaries at a small cost in nodes.'})
notes.update({
555:'Flatter hatching changes rhythm but loses contrast in some fine lines.',
556:'Diagonal strokes produce little overall change.',
557:'Steeper strokes have no clear development benefit.',
558:'A wash softens dark gaps but can mute delicate lines. Small uncertain gain.',
559:'Wider strokes swallow some negative space.',
560:'Flatter lines also lose points on replication.',
561:'Diagonal strokes weaken on the second block.',
562:'Steeper hatching helps this block only.',
563:'Another small gain for the wash, within sampling uncertainty.',
564:'Wider marks are roughly neutral on replication.',
565:'Even on periodic fields alone, distance ridges miss the long-term variety floor.',
566:'The periodic subset does not produce a clear replication gain.'})
notes.update({
567:'Five tone steps preserve the rhythm of waves but some surfaces still read as softly lit.',
568:'Line bands clarify the long curves. Small repeated outlines can merge in dense areas.',
569:'Short flow strokes add grain and interrupt the broad color shapes. Watch for black gaps.',
570:'Diffuse color variation can create depth without lighting but loses crisp boundaries.',
571:'Stepped shading sometimes feels like a contour map. Repeated bands can flatten the hierarchy.',
572:'Thin outlines keep more open space than relief. Narrow gaps sometimes disappear.',
573:'The strokes give a dry brush effect but sometimes read as scratches.',
574:'Smooth transitions preserve the larger shapes. The weakest cases look out of focus.',
575:'Two-tone silhouettes use negative space well when the curves are distinct.',
576:'Hard boundaries retain crisp rhythm. Near-uniform fields can leave only a single thin line.'})
notes.update({
577:'Keep uninterrupted gyroids and give waves broad steps of color.',
578:'Five tones on waves only. Check the rhythm of adjacent bands and the balance of dark and light areas.',
579:'Keep continuous shading on waves and step only the gyroids.',
580:'Repeating cells can become overly similar at this scale.'})
notes.update({
581:'Restore the underlying field and wrap the palette back toward its first tone. Wispy forms gain depth without extra lighting, but some repeating bands grow heavy.',
582:'Five stepped tones separate broad shapes, with a risk of speckle on busy fields.',
583:'Fine contour ink reveals boundaries but can disappear on dark backgrounds.',
584:'Fine tangent strokes lift the mean but repeat a dense thread texture too often.',
585:'Heavy strokes tend to leave holes between patches of pigment.',
586:'A wash works especially well on diffuse fields but can blur some geometry.',
587:'Repeating tones make strong silhouettes but break up small shapes.',
588:'Very dark outlines often lose the main gesture.',
589:'The mean rises again, but image variety misses the long-term floor.',
590:'The thick marks crowd each other and lose fine contours.',
591:'Six areas of color create simple, readable bands. Many rings look interchangeable.',
592:'Alternating light and dark pigment recreates the appearance of relief without actual shading.',
593:'Sparse lines leave some compositions almost empty.',
594:'Strokes perpendicular to the contours give a starburst or fur texture. Some shadows close up.',
595:'A single hatch pass gives clear boundaries but overemphasizes thin ripples.',
596:'Flat color distinguishes the larger shapes but reduces the variety of periodic forms.',
597:'Stripes tend to look shiny despite the absence of lighting.',
598:'Fine marks lose contrast and become noisy at the edges.',
599:'Short rays echo the source shape. The darkest examples are difficult to read.',
600:'The line weight is more readable on large shapes. Small repeated bands dominate some images.'})
notes.update({
591:'Flatten periodic relief into six bands. Rings read clearly, but some circles look interchangeable.',
592:'Alternate dark and light stops. Many of the bands look metallic again.',
593:'A single series of contour lines creates crisp rings and large empty areas.',
594:'Short strokes following the gradient resemble rays on circles and tufts on cells. Check for nearly black gaps.',
595:'One hatch mask gives a simple rhythm but reduces image separation.',
596:'Rows of stepped color simplify the larger forms, with a noticeable raw score cost.',
597:'Alternating light and dark tones resemble shaded plastic and lose detail.',
598:'Fine concentric outlines can become too dense at small scales.',
599:'Light catches the tips of each short stroke. Some dark backgrounds are overly dominant.',
600:'Hatching changes the rhythm, although some fine repetitions interfere visually.',
601:'Use color washes on flame and deposition, stepped pigment on fibrous textures and fine strokes on selected carved waves and rings.',
602:'Higher raw quality and fewer heavy metallic surfaces. A few quiet fields become noisy threads.',
603:'Use washes and stepped pigment, with short outward strokes for gyroids and broad colored bands for radial sources.',
604:'More graphic bands, soft fields and pen textures. A few planar shapes lose depth or repeat a ring motif.'})
notes.update({
605:'Removing relief alone often lets the lines disappear into the background.',
606:'A light paper ground leaves too little separation between the marks and the substrate.',
607:'Dark grounds improve some curves, but gray marks still merge into flat fields.',
608:'Light lines on a darker wash improve shape definition in some regions but create visual clutter elsewhere.',
609:'Stepped background color adds boundaries that compete with the contours.',
610:'The same loss of contrast appears in the second block.',
611:'Light paper mutes the edge hierarchy.',
612:'Gray on gray leaves too few distinct shapes.',
613:'The wash can overpower both the gesture and the fine strokes.',
614:'The steps are visible but the composition rarely improves.'})
notes.update({
615:'Eclipse puts a soft disc in grainy haze. The repeated halo weakens the differences between sources.',
616:'A flat disc stands apart from a two-tone field. Strong silhouette, limited variation in placement.',
617:'Contour inlay keeps more surface rhythm, though the inner lines compete with the silhouette.',
618:'Coastal contours add small marks around the focal shape. The busier edges reduce clarity.',
619:'A luminous ribbon leaves open space around the subject. The quieter examples lose definition.',
625:'Curl carries the original geometry into broad soft strokes.',
626:'Deposited pigment follows the source. Stains introduce depth without a lighting pass.',
627:'Flowing pigment and a translucent field create luminous clouds. Watch for repeated glowing centers.',
628:'A sharp silhouette bends in the current. Some shapes lose their internal rhythm.',
629:'Stepped color separates planes, sometimes leaving coarse paper edges.',
635:'Cloud softens the printed terraces but loses some of their graphic contrast.',
636:'Fresco breaks up solid areas with smaller marks, sometimes at the expense of a clear focal point.',
637:'Cell gradients pull terraces into angular blocks. The best ones retain a clear rhythm of large and small shapes.',
638:'Stencil cuts into the field. Large dark gaps sometimes disconnect the shapes.',
639:'Threads follow the source direction. Fine strokes give movement but repeat a familiar treatment.',
645:'Five flat tones divide the plane. Large shapes read clearly, though similar muted centers recur.',
646:'Bands cut through hard boundaries. Dense intersections can obscure the larger masses.',
647:'Smooth dye spreads between angular cells. Highlights can still read as relief.',
648:'Hatching picks out edges against dark negative space. Thin shapes sometimes crowd the center.',
649:'Brush marks cross the cells. The swirling foreground often overwhelms the underlying structure.'})
for start in (615,625,635,645):
 for n in range(start,start+5):
  notes[n+5]='Second seed block. '+notes[n]
notes.update({
655:'The veil softens waves while inlay keeps sharp marks on gyroids. Some discs still feel disconnected from the pattern.',
656:'Second block. Compare the atmospheric centers against 604 and check how often similar shapes recur.'})
notes.update({
657:'Diffuse gyroids trade the crisp inlaid disc for a soft, repeating pulse.',
658:'Second block. The wash follows the original rhythm but some edges lose definition.',
659:'Use clouds on printed waves, translucent pigment on lit waves and sharp cutouts on gyroids. Check broad bands for excessive repetition.',
660:'Second block. The angular rhythm remains legible alongside softer washes. The darkest cutouts lose detail.'})
notes.update({
661:'Dark lines follow the color breaks. The repeating contours can flatten the hierarchy.',
662:'A soft geometric pattern crosses a sharp reserve. The two scales often look disconnected.',
663:'Broad curled strokes add movement, although some marks still look like glossy ridges.',
664:'Grain follows the underlying shapes. Bright speckling can overwhelm the edges.',
665:'Mist crosses the periodic source. The central form sometimes looks pasted onto the background.',
666:'Second block. Dark lines follow the color breaks. The repeating contours can flatten the hierarchy.',
667:'Second block. A soft geometric pattern crosses a sharp reserve. The two scales often look disconnected.',
668:'Second block. Broad curled strokes add movement, although some marks still look like glossy ridges.',
669:'Second block. Grain follows the underlying shapes. Bright speckling can overwhelm the edges.',
670:'Second block. Mist crosses the periodic source. The central form sometimes looks pasted onto the background.',
671:'A translucent foreground partly hides a luminous mass. Check whether the source and the light read as one composition.',
672:'A light wash covers flowing pigment. Soft transitions create depth but some images lack a strong focal area.',
673:'Short brush marks follow the gradient. Dense groups of equally sharp marks can compete for attention.',
674:'Fibers under a soft veil. Repeated fine ridges still suggest a sculpted surface.',
675:'Fluid bands cross the source. Look for competition between large and small shapes.',
676:'Second block. A translucent foreground partly hides a luminous mass. Check whether the source and the light read as one composition.',
677:'Second block. A light wash covers flowing pigment. Soft transitions create depth but some images lack a strong focal area.',
678:'Second block. Short brush marks follow the gradient. Dense groups of equally sharp marks can compete for attention.',
679:'Second block. Fibers under a soft veil. Repeated fine ridges still suggest a sculpted surface.',
680:'Second block. Fluid bands cross the source. Look for competition between large and small shapes.',
681:'Stepped pigment creates interlocking flat shapes, with some repeated camouflage patterns.',
682:'Dragged pigment creates watercolor edges and quieter zones. A few results dissolve into haze.',
683:'Long bristles turn along the source. Some strokes group into clear tufts while others look like speckles.',
684:'Short dabs leave pieces of the ground visible. High contrast can make the marks resemble noise.',
685:'Stepped paint on longer strokes. Check whether the brush direction remains visible.',
686:'Second block. Stepped pigment creates interlocking flat shapes, with some repeated camouflage patterns.',
687:'Second block. Dragged pigment creates watercolor edges and quieter zones. A few results dissolve into haze.',
688:'Second block. Long bristles turn along the source. Some strokes group into clear tufts while others look like speckles.',
689:'Second block. Short dabs leave pieces of the ground visible. High contrast can make the marks resemble noise.',
690:'Second block. Stepped paint on longer strokes. Check whether the brush direction remains visible.'})
notes.update({
691:'Bristle strokes on organic sources and a translucent foreground on terrain. Look for repeated luminous figures at the center.',
692:'Second block. Some figures have strong outlines but little internal contrast. Others depart from the repeated geometry of the parent.',
693:'Directional washes carry color through irregular fields. Some geometric sources show shiny ridges through the brush marks.',
694:'Second block. Look for moments where the diffuse ground supports the central gesture and where it dissolves into fog.'})
notes.update({
695:'A softer shape treatment replaces pigment deposition in 691. Check the strength of the silhouette.',
696:'Second block. Compare this with 692 for small changes in the softer shapes.',
697:'The cut silhouettes preserve negative space, partly offsetting the softer atmospheric centers. Some bands feel too uniform.',
698:'Second block. The mixture keeps distinct sharp and soft treatments, but the glowing subjects can repeat.'})
notes.update({
699:'Short bristles follow the slopes. On cells, repeated tufts can crowd out the ground.',
700:'Thinner marks leave narrow breaks between strokes. Check whether the fine lines clarify or obscure the underlying pattern.',
701:'Long strokes curl along the field. Watch for repeated textures that overwhelm the larger shapes.',
702:'Four tones divide the ground into flat shapes beneath the brush marks.',
703:'Transport the ink before painting. Look for color breaks that follow the same direction as the marks.',
704:'Second block. Short bristles follow the slopes. On cells, repeated tufts can crowd out the ground.',
705:'Second block. Thinner marks leave narrow breaks between strokes. Check whether the fine lines clarify or obscure the underlying pattern.',
706:'Second block. Long strokes curl along the field. Watch for repeated textures that overwhelm the larger shapes.',
707:'Second block. Four tones divide the ground into flat shapes beneath the brush marks.',
708:'Second block. Transport the ink before painting. Look for color breaks that follow the same direction as the marks.',
709:'A tighter frame lets luminous forms extend past the edges. Some subjects lose their silhouette.',
710:'Vary the framing and number of transforms. Small isolated subjects sometimes get lost against the wash.',
711:'Bend the luminous layer before applying the foreground. Look for a more open silhouette.',
712:'Broken brush marks control where the foreground appears. Check separation between the two planes.',
713:'A sharper mask and stepped color create a paper edge against the glow.',
714:'Second block. A tighter frame lets luminous forms extend past the edges. Some subjects lose their silhouette.',
715:'Second block. Vary the framing and number of transforms. Small isolated subjects sometimes get lost against the wash.',
716:'Second block. Bend the luminous layer before applying the foreground. Look for a more open silhouette.',
717:'Second block. Broken brush marks control where the foreground appears. Check separation between the two planes.',
718:'Second block. A sharper mask and stepped color create a paper edge against the glow.'})
notes.update({
719:'Use thin strokes only on radial sources. The rings remain legible behind the short marks.',
720:'Second block. Look for excessive repetition near the center and changes in contrast at the outer edge.'})
notes.update({
721:'Apply chalk to textured waves and longer marks to textured radial patterns. Crop the light on terrain derived from relief.',
722:'Second block. A few enlarged subjects lose their edges. Check the balance of open space and brush detail.',
723:'Thin chalk breaks up cell interiors while sharp paper edges cut across luminous terrain. Both edits target textured graphs.',
724:'Second block. The strongest colors emphasize the small marks. Dense clusters can obscure the larger forms.'})
notes.update({
725:'Keep the bristles on radial sources over a stepped ground. Rings and sharp marks compete in the busiest examples.',
726:'Second block. Compare the broad color steps with the finer lines of 720.'})
notes.update({
727:'Use stepped color on textured waves, thin marks on textured rings and closer framing on textured terrain. Check the spacing of the brush marks.',
728:'Second block. The light reaches beyond the frame more often. The closest views can lose the subject.',
729:'Use thin marks on waves and stepped color on radial sources originally sampled as relief. Frame textured terrain more tightly.',
730:'Second block. Thin strokes can soften the hard edges, though repeated tufts are still visible.'})
notes.update({
731:'Keep only the closer framing of luminous forms on textured terrain. Waves and radial sources use the baseline treatment.',
732:'Same framing as 728 on textured terrain. Both brush treatments have been removed.'})
notes.update({
733:'A moving wash softens the relief. Cloudy examples lose a clear focal point.',
734:'Bright bands trace the edges of the wash. Some outlines compete with the color transitions.',
735:'Five colors divide the wash. Muted examples can become indistinct patches.',
736:'A single thin contour separates soft areas. Look for a clear hierarchy between line and color.',
737:'Color follows distance from one boundary. The broad halos often obscure the original geometry.',
738:'Second block. A moving wash softens the relief. Cloudy examples lose a clear focal point.',
739:'Second block. Bright bands trace the edges of the wash. Some outlines compete with the color transitions.',
740:'Second block. Five colors divide the wash. Muted examples can become indistinct patches.',
741:'Second block. A single thin contour separates soft areas. Look for a clear hierarchy between line and color.',
742:'Second block. Color follows distance from one boundary. The broad halos often obscure the original geometry.',
743:'A stepped ground shows through wider hatching. Check the balance of large shapes and fine marks.',
744:'A shaded ground softens the transition from paper to ink. The faintest marks can disappear.',
745:'Wide ribbons create bold shapes but can close up smaller gaps.',
746:'Contours replace hatching. Some irregular boundaries pick up too much detail.',
747:'A softer field guides wider hatching. Dense areas can merge into a single heavy shape.',
748:'Second block. A stepped ground shows through wider hatching. Check the balance of large shapes and fine marks.',
749:'Second block. A shaded ground softens the transition from paper to ink. The faintest marks can disappear.',
750:'Second block. Wide ribbons create bold shapes but can close up smaller gaps.',
751:'Second block. Contours replace hatching. Some irregular boundaries pick up too much detail.',
752:'Second block. A softer field guides wider hatching. Dense areas can merge into a single heavy shape.',
753:'Slow movement along the edges of flat pigment. Look for retained negative space.',
754:'Fine curls roughen the edges without breaking up the whole surface.',
755:'Distort the underlying forms before separating the colors. The stepped shapes remain legible.',
756:'A small amount of grain crosses the blocks of color. Check whether the large planes still read clearly.',
757:'A cell gradient carries color across the paper. Watch for repeated angular marks.',
758:'Second block. Slow movement along the edges of flat pigment. Look for retained negative space.',
759:'Second block. Fine curls roughen the edges without breaking up the whole surface.',
760:'Second block. Distort the underlying forms before separating the colors. The stepped shapes remain legible.',
761:'Second block. A small amount of grain crosses the blocks of color. Check whether the large planes still read clearly.',
762:'Second block. A cell gradient carries color across the paper. Watch for repeated angular marks.'})
notes.update({
763:'A thin boundary on waves and a soft wash on radial sources, both limited to texture. Shaded grounds vary with the source family.',
764:'Compare the broad shapes between the lines and the few images where the wash obscures detail.',
765:'Keep the changes to waves and radial textures. Use shaded grounds only on the irregular source families.',
766:'Second block. Some shadows read as depth even when the lines remain flat.',
767:'Roughen the edges of waves, soften the fibrous fields and shade selected printed grounds.',
768:'Second block. Look for loss of clean graphic areas as the surfaces become more painterly.'})
notes.update({
769:'Preserve graphic representation by limiting the contour treatment to relief waves and using stepped paper on irregular hatching.',
770:'Compare the broad shapes with the narrow lines on waves. Some textures lose contrast.'})
notes.update({
771:'An independent branching drawing crosses a colored silhouette. The two shapes often have little connection.',
772:'A grid of paths determines the width and direction of the surrounding color bands. Bold, though the composition repeats across sources.',
773:'Growth starts at a polygon boundary. Rejected for spiky edges.',
774:'Cracks cut into a soft ground. Some examples contain too few marks to establish a rhythm.',
775:'Fine paths traverse the edge of a shape. The halo can overwhelm the linework.',
776:'Second block. An independent branching drawing crosses a colored silhouette. The two shapes often have little connection.',
777:'Second block. A grid of paths determines the width and direction of the surrounding color bands. Bold, though the composition repeats across sources.',
778:'Second block. Growth starts at a polygon boundary. Rejected for spiky edges.',
779:'Second block. Cracks cut into a soft ground. Some examples contain too few marks to establish a rhythm.',
780:'Second block. Fine paths traverse the edge of a shape. The halo can overwhelm the linework.',
781:'Offset bands follow the same branch structure as the central ink line. The hierarchy remains legible, but the overall pattern can repeat.',
782:'Twisting the distance field gives strong movement but almost every composition spirals.',
783:'Tile routes turn into an all-over vortex. The same circular motion recurs too often.',
784:'A growing curve divides several tones. Some borders become too busy.',
785:'Bands widen into open areas between fractured seams. Sparse versions feel unfinished.',
786:'Second block. Offset bands follow the same branch structure as the central ink line. The hierarchy remains legible, but the overall pattern can repeat.',
787:'Second block. Twisting the distance field gives strong movement but almost every composition spirals.',
788:'Second block. Tile routes turn into an all-over vortex. The same circular motion recurs too often.',
789:'Second block. A growing curve divides several tones. Some borders become too busy.',
790:'Second block. Bands widen into open areas between fractured seams. Sparse versions feel unfinished.',
791:'Flat tones around a fractal silhouette. The island often sits heavily in the center.',
792:'A current changes the silhouette and softens the boundary. Interior areas lack detail.',
793:'A deposited wash separates the edge from an inky center. Large empty shapes can overwhelm the picture.',
794:'A small number of tones and lines follow the fractal. Some shapes have little internal contrast.',
795:'Fine paths cross a luminous field. Some lines cut across the focal point.',
796:'Second block. Flat tones around a fractal silhouette. The island often sits heavily in the center.',
797:'Second block. A current changes the silhouette and softens the boundary. Interior areas lack detail.',
798:'Second block. A deposited wash separates the edge from an inky center. Large empty shapes can overwhelm the picture.',
799:'Second block. A small number of tones and lines follow the fractal. Some shapes have little internal contrast.',
800:'Second block. Fine paths cross a luminous field. Some lines cut across the focal point.',
801:'A network of varying density determines the count and placement of color bands. Large gaps weaken a few drawings.',
802:'Pigment enters the spaces between the paths. In some examples only a thin mark survives.',
803:'The network appears over a full wash. Dark colors sometimes hide its structure.',
804:'Ink bands follow the skeleton over pigment. Dense patterns compete with the grain.',
805:'A cellular flow breaks the network into angular patches. The underlying shapes are harder to read.',
806:'Second block. A network of varying density determines the count and placement of color bands. Large gaps weaken a few drawings.',
807:'Second block. Pigment enters the spaces between the paths. In some examples only a thin mark survives.',
808:'Second block. The network appears over a full wash. Dark colors sometimes hide its structure.',
809:'Second block. Ink bands follow the skeleton over pigment. Dense patterns compete with the grain.',
810:'Second block. A cellular flow breaks the network into angular patches. The underlying shapes are harder to read.'})
notes.update({
811:'Color bands surround connected paths on a dark ground. The clearest prints balance wide gaps with narrow channels.',
812:'Branches determine the shapes of the neighboring blocks. Thin twigs can carry too much weight.',
813:'A second set of lines follows distance from the tile network. In dark examples the background swallows the edges.',
814:'A luminous mass behind branch contours. A high score can hide the disconnect between the two shapes.',
815:'Fine boundaries inside broad color transitions. Many images still read as embossed relief.',
816:'Second block. Color bands surround connected paths on a dark ground. The clearest prints balance wide gaps with narrow channels.',
817:'Second block. Branches determine the shapes of the neighboring blocks. Thin twigs can carry too much weight.',
818:'Second block. A second set of lines follows distance from the tile network. In dark examples the background swallows the edges.',
819:'Second block. A luminous mass behind branch contours. A high score can hide the disconnect between the two shapes.',
820:'Second block. Fine boundaries inside broad color transitions. Many images still read as embossed relief.'})
notes.update({
821:'Tile streets on periodic fields, illuminated branches on terrain and cells. Some lines compete with the central light.',
822:'Second block. Watch for repeated glowing centers.',
823:'Vary the type of network for radial reliefs. Luminous drawings and tile paths replace selected contours.',
824:'Second block. The light can obscure the branching rhythm beneath it.'})
notes.update({
825:'Offset contours echo the edge of the luminous shape. Large bright areas can flatten the interior.',
826:'The luminous field directs branching lines. The point of interest can get lost where the two overlap.',
827:'Reserve space for the light by stopping the contour lines outside it. Check the gap between the outline and the interior.',
828:'Cracks originate in the luminous field. Lines can become too coarse to frame small subjects.',
829:'A current carries the linework around the bright form. Some marks gather into busy clusters.',
830:'Second block. Offset contours echo the edge of the luminous shape. Large bright areas can flatten the interior.',
831:'Second block. The luminous field directs branching lines. The point of interest can get lost where the two overlap.',
832:'Second block. Reserve space for the light by stopping the contour lines outside it. Check the gap between the outline and the interior.',
833:'Second block. Cracks originate in the luminous field. Lines can become too coarse to frame small subjects.',
834:'Second block. A current carries the linework around the bright form. Some marks gather into busy clusters.',
835:'Without the luminous layer, branching contours and colored streets share the task of organizing the picture.',
836:'Second block. The larger shapes are legible but some prints repeat the same layout.'})
notes.update({
837:'Luminous contours appear on both groups of printed sources. Strong scores, though the subject repeats.',
838:'Second block. Look for overlap between the lines and central light.',
839:'Limit the luminous shapes to terrain and cells. Leave an open area around each one and use tiles on waves and rings.',
840:'Second block. The gap keeps fine detail legible. Check whether the silhouette still relates to the surrounding linework.',
841:'Use the light to direct the branches on terrain and cells. Other contours form tile streets.',
842:'Second block. The lines cross the subject more often than in 840.'})
notes.update({
843:'Sculptural control. Facets catch light but folds often read as plain ramps.',
844:'Painterly control. Pigment-like edges sometimes overwhelm the underlying geometry.',
845:'Illustrative control. Lines clarify facets and can crowd the estuary.',
846:'Graphic control. Streets hold together better than the large empty folds.',
847:'Atmospheric control. Streets lose definition while estuaries suggest depth.',
848:'Sculptural replication. Watch for inflated seams.',
849:'Painterly replication. Compare the texture scale to the width of each band.',
850:'Illustrative replication. The strongest outlines divide broad regions.',
851:'Graphic replication. Large gaps can leave little to explore.',
852:'Atmospheric replication. Softening alone rarely creates a sense of space.',
853:'Layout-dependent rendering. Reserve soft atmosphere for flowing fields and emphasize lines on streets and facets.',
854:'Replication. Check the loss of contour variety against 836.',
855:'Change only a subset of branch slots. Preserve other layouts and some branches.',
856:'Replication of selective replacement. Check both new line shapes and balance among the strongest images.'})
notes.update({
857:'Diagnostic on 32 top sculptural originals. Plain palette mapping exposes the structure left without light.',
858:'Same selected originals. Pigment deposition often dissolves important boundaries.',
859:'Same selected originals. Trace Flow follows the field, picking out small changes in direction.',
860:'Same selected originals. Five value bands simplify silhouettes but can erase internal detail.',
861:'Same selected originals. Softened palette mapping tests whether smooth value transitions convey space.'})
notes.update({
862:'Remove the fractal flame and expand the foreground to full coverage.',
863:'Remove the foreground and inspect the flame alone.',
864:'Simplify the flame to four values and use the mask for negative space.',
865:'Trace strokes along the flame field without the foreground.',
866:'Diffuse the flame alone to test atmospheric depth.'})
notes.update({
867:'Fine strokes follow the surface. Some Flame backgrounds show unwanted flecks.',
868:'Shorter, wider strokes gain weight but can fill quiet gaps.',
869:'Use pigment concentration as a mask over the original field. Many ridges lose definition.',
870:'Fine strokes on the second block. Inspect the patterned fields and the noisy dark grounds.',
871:'Broad strokes on the second block. Check texture against silhouette clarity.',
872:'Pigment replication. Soft masses often obscure the main structure.',
873:'Restrict fine strokes to mixed or ridged fields. Retain continuous tones.',
874:'Use the same directional strokes over five flat value bands.',
875:'Replication of selective etching. The gains vary with the size of the underlying shapes.',
876:'Replication of stepped color. Check whether the bands still leave room for the linework.',
877:'Keep the darkest Flame color unchanged under strokes to protect negative space.',
878:'Dark ground replication. Check the outer silhouette and small highlights.'})
notes.update({
879:'Diffuse only the foreground veil. Some focal forms float over an indistinct background.',
880:'Replication. Compare the soft foreground with the original on matching seeds.',
881:'Reduce foreground opacity and soften its mask without adding a node.',
882:'Replication. A thinner veil retains fine wisps but sometimes makes them look solid.',
883:'Engrave existing relief fields only. Leave every Flame composition unchanged.',
884:'Replication of relief-only engraving. Inspect the direction of strokes across large surfaces.'})
notes.update({
885:'Stipple the surface. The dot pattern can disappear at thumbnail size.',
886:'Hatching across stepped values. Look for diagonal rhythm and broad shapes.',
887:'Flat value bands keep cells clear but can close off narrow channels.',
888:'Short, direction-dependent strokes can give smooth forms a furry surface.',
889:'Stipple replication. Some fields still suggest a raised surface.',
890:'Hatching replication. The largest shapes survive better than small ridges.',
891:'Flat bands replication. Check the balance of positive and negative space.',
892:'Short strokes replication. Direction is legible but often overwhelms the field.',
893:'Pick out contours with light and dark ink. Some empty interiors lose definition.',
894:'Gradient strokes often form spikes. Excluded from the combined treatments.',
895:'Dots over flat bands. Check for speckling across broad expanses.',
896:'Contour replication. Closely spaced rings can become crowded.',
897:'Gradient replication. Spikes persist around radial forms.',
898:'Dotted print replication. Dense marks obscure some silhouettes.',
899:'Choose between engraving, cut paper, contours and dotted print using field structure.',
900:'Also use hatching on deformed fields and contours on advected fields.',
901:'Selective replication. Compare the unchanged engravings with the substitutions.',
902:'Broad replication. Check how much structure remains in the flat areas.'})
notes.update({
903:'Retain engraving on non-cell ridges. The initial radial check misses circles represented as shape nodes.',
904:'Replication. Check dense circles, which can lose their narrow gaps.',
905:'Detect circular bands inside transformations and keep their engraving. Other fields use the previous selection rule.',
906:'Replication of the circular band rule. Compare with 884 and 902 on the same seeds.'})
notes.update({
907:'Bend and taper a banded primitive before mirroring both axes. Watch the corners where stripes crowd together.',
908:'Twist a motif inside a wallpaper repeat and vary scale with a Möbius mapping.',
909:'Use distance from tiled outlines to create nested flat shapes. Clear silhouettes, sometimes repetitive.',
910:'Dihedral folds under a Joukowski transform. Pinched centers limit legibility.',
911:'Replication. Bend and taper a banded primitive before mirroring both axes. Watch the corners where stripes crowd together.',
912:'Replication. Twist a motif inside a wallpaper repeat and vary scale with a Möbius mapping.',
913:'Replication. Use distance from tiled outlines to create nested flat shapes. Clear silhouettes, sometimes repetitive.',
914:'Replication. Dihedral folds under a Joukowski transform. Pinched centers limit legibility.',
915:'Move the wallpaper before the distance transform. Larger gaps break up regular repetition.',
916:'Bend a single reflected form. Some sweeps become ambiguous at the crop.',
917:'Mirror an undulating outline and turn the spaces between curves into bands.',
918:'Reserve a broad flat ground around the portal shapes. Watch where fine details vanish.',
919:'Replication. Move the wallpaper before the distance transform. Larger gaps break up regular repetition.',
920:'Replication. Bend a single reflected form. Some sweeps become ambiguous at the crop.',
921:'Replication. Mirror an undulating outline and turn the spaces between curves into bands.',
922:'Replication. Reserve a broad flat ground around the portal shapes. Watch where fine details vanish.',
923:'Different layouts share the same cut-paper finish.',
924:'Map five steps to large flat areas and a bright accent.',
925:'Use hatching over the same silhouettes. Diagonals can compete with the shape.',
926:'Render the same layouts with short paint strokes. The strokes sometimes obscure the geometry.',
927:'Replication. Different layouts share the same cut-paper finish.',
928:'Replication. Map five steps to large flat areas and a bright accent.',
929:'Replication. Use hatching over the same silhouettes. Diagonals can compete with the shape.',
930:'Replication. Render the same layouts with short paint strokes. The strokes sometimes obscure the geometry.'})
notes.update({
931:'Choose between four layouts. Use broad negative space only on the portal layout.',
932:'Keep the same geometry while extending the flat ground treatment across layouts.',
933:'Use seven steps and a bright internal band on some layouts. Watch for overly dense stripes.',
934:'Four layouts on the replication block. Check contrast in the darker palettes.',
935:'Flat grounds on the replication block. Some foreground shapes merge into a single mass.',
936:'Inlay replication. Additional value changes can weaken the graphic silhouette.'})
notes.update({
937:'Open a large quiet area with a curved mask. It sometimes cuts through the main motif.',
938:'Break the repeat into panels. The gaps can look like bars laid across the pattern.',
939:'Change scale and framing. Strong crops can hide the subject.',
940:'Set stronger light and dark endpoints. Look for shapes merging at the extremes.',
941:'Replication. Open a large quiet area with a curved mask. It sometimes cuts through the main motif.',
942:'Replication. Break the repeat into panels. The gaps can look like bars laid across the pattern.',
943:'Replication. Change scale and framing. Strong crops can hide the subject.',
944:'Replication. Set stronger light and dark endpoints. Look for shapes merging at the extremes.',
945:'Share the graphic choices between simple reliefs and repeated ink textures.',
946:'Compare stronger contrast in the shared pool. Dark single inks sometimes lose their background.',
947:'Preserve complex reliefs and replace simpler fields plus some ink drawings.',
948:'Keep reliefs and vary repeated drawings on paper instead.',
949:'Replication. Share the graphic choices between simple reliefs and repeated ink textures.',
950:'Replication. Compare stronger contrast in the shared pool. Dark single inks sometimes lose their background.',
951:'Replication. Preserve complex reliefs and replace simpler fields plus some ink drawings.',
952:'Replication. Keep reliefs and vary repeated drawings on paper instead.',
953:'Light the smooth underlying geometry at low strength. Some arches lose their edges.',
954:'Stronger lighting emphasizes folds but can create dark pits.',
955:'Light the actual stepped print to retain flat color and pick out its boundaries.',
956:'Hatching over the same geometry. Check the spacing against fine curves.',
957:'Short strokes on the same geometry. Look for loss of silhouette.',
958:'Replication. Light the smooth underlying geometry at low strength. Some arches lose their edges.',
959:'Replication. Stronger lighting emphasizes folds but can create dark pits.',
960:'Replication. Light the actual stepped print to retain flat color and pick out its boundaries.',
961:'Replication. Hatching over the same geometry. Check the spacing against fine curves.',
962:'Replication. Short strokes on the same geometry. Look for loss of silhouette.',
963:'Preserve the paper color in single-ink layouts to avoid collapsed contrast.',
964:'Use strong light on folded bands and beveled edges on portals. Keep paper treatments flat.',
965:'Test the same lighting choices on the original print collection.',
966:'Strengthen the endpoints of the palette while varying the lighting by geometry.',
967:'Replication. Preserve the paper color in single-ink layouts to avoid collapsed contrast.',
968:'Replication. Use strong light on folded bands and beveled edges on portals. Keep paper treatments flat.',
969:'Replication. Test the same lighting choices on the original print collection.',
970:'Replication. Strengthen the endpoints of the palette while varying the lighting by geometry.'})
notes.update({
937:'A wide unprinted region breaks the repeat but can obscure the focal shape.',
938:'Straight intervals create panels. Some look like bars across the design.',
939:'Change scale and shift the center. Look for abrupt crops.',
940:'Use ink and ivory endpoints. Watch for merging shapes.',
941:'Replication. A wide unprinted region breaks the repeat but can obscure the focal shape.',
942:'Replication. Straight intervals create panels. Some look like bars across the design.',
943:'Replication. Change scale and shift the center. Look for abrupt crops.',
944:'Replication. Use ink and ivory endpoints. Watch for merging shapes.',
945:'Replace fewer reliefs by using some repeated ink textures instead.',
946:'Share the substitutions with ink textures and increase contrast. Some single inks go dark.',
947:'Preserve the more complex reliefs. Check dark palettes for detail loss.',
948:'Preserve all reliefs and replace a subset of drawings.',
949:'Replication. Replace fewer reliefs by using some repeated ink textures instead.',
950:'Replication. Share the substitutions with ink textures and increase contrast. Some single inks go dark.',
951:'Replication. Preserve the more complex reliefs. Check dark palettes for detail loss.',
952:'Replication. Preserve all reliefs and replace a subset of drawings.',
953:'Low relief on the continuous field. Rounded forms often look soft.',
954:'Deep relief on the continuous field. Facets may turn into dark pits.',
955:'Light the stepped print to retain flat interiors and highlight edges.',
956:'Hatch the same geometry. Some contours compete with the marks.',
957:'Short brush strokes reduce the distinction between the shapes.',
958:'Replication. Low relief on the continuous field. Rounded forms often look soft.',
959:'Replication. Deep relief on the continuous field. Facets may turn into dark pits.',
960:'Replication. Light the stepped print to retain flat interiors and highlight edges.',
961:'Replication. Hatch the same geometry. Some contours compete with the marks.',
962:'Replication. Short brush strokes reduce the distinction between the shapes.',
963:'Keep the paper color as an endpoint for single inks. Check the contrast of the dark prints.',
964:'Keep paper flat, light folds deeply and bevel the portals.',
965:'Light folds deeply and bevel portals in the original collection.',
966:'Add light and dark palette endpoints to the mixed treatments.',
967:'Replication. Keep the paper color as an endpoint for single inks. Check the contrast of the dark prints.',
968:'Replication. Keep paper flat, light folds deeply and bevel the portals.',
969:'Replication. Light folds deeply and bevel portals in the original collection.',
970:'Replication. Add light and dark palette endpoints to the mixed treatments.',
971:'Light only folded reliefs. Other shapes retain flat fills and the ink treatment.',
972:'Bevel only portals. Compare the edges with the plain prints.',
973:'Use deep light only on folds, protecting a larger share of original reliefs.',
974:'Replication. Light only folded reliefs. Other shapes retain flat fills and the ink treatment.',
975:'Replication. Bevel only portals. Compare the edges with the plain prints.',
976:'Replication. Use deep light only on folds, protecting a larger share of original reliefs.'})
notes.update({
977:'Bend tile paths and color the distance from each line. Watch for broad dark bands.',
978:'Grow a shape outline into a curved boundary. Large unbroken centers can swallow detail.',
979:'Use cell distance to vary a lattice. Low contrast can obscure the center.',
980:'Reflect and bend a striped shape. Crops sometimes lose the main motif.',
981:'Replication. Bend tile paths and color the distance from each line. Watch for broad dark bands.',
982:'Replication. Grow a shape outline into a curved boundary. Large unbroken centers can swallow detail.',
983:'Replication. Use cell distance to vary a lattice. Low contrast can obscure the center.',
984:'Replication. Reflect and bend a striped shape. Crops sometimes lose the main motif.',
985:'Give the narrowest path bands a light accent.',
986:'Use the shape as a guide for tile connections before mapping the distance bands.',
987:'Change the spacing of a triangular lattice across the frame.',
988:'Apply the print palette directly to the original surface.',
989:'Replication. Give the narrowest path bands a light accent.',
990:'Replication. Use the shape as a guide for tile connections before mapping the distance bands.',
991:'Replication. Change the spacing of a triangular lattice across the frame.',
992:'Replication. Apply the print palette directly to the original surface.',
993:'Reuse paper and ink colors on curved tile paths.',
994:'Use the original ink on offset mosaics.',
995:'Print nested arches using the existing paper swatch. Watch for repeated triangular stars.',
996:'Twist and repeat the original ink as a tiled print.',
997:'Replication. Reuse paper and ink colors on curved tile paths.',
998:'Replication. Use the original ink on offset mosaics.',
999:'Replication. Print nested arches using the existing paper swatch. Watch for repeated triangular stars.',
1000:'Replication. Twist and repeat the original ink as a tiled print.',
1001:'Alternate arches with twisted tiling in a subset of hatched drawings.',
1002:'Combine ink arches with a smaller share of reliefs reinterpreted as mosaics.',
1003:'Alternate tiled and arched prints alongside the mosaics.',
1004:'More mosaics and fewer ink substitutions. Compare overall variety with the baseline.',
1005:'Replication. Alternate arches with twisted tiling in a subset of hatched drawings.',
1006:'Replication. Combine ink arches with a smaller share of reliefs reinterpreted as mosaics.',
1007:'Replication. Alternate tiled and arched prints alongside the mosaics.',
1008:'Replication. More mosaics and fewer ink substitutions. Compare overall variety with the baseline.',
1009:'Rotate the grid and shift its center. Some tight repeats become crowded.',
1010:'Mix offset grids with arches and variable spacing.',
1011:'Expand the same rule to more hatched drawings.',
1012:'Replication. Rotate the grid and shift its center. Some tight repeats become crowded.',
1013:'Replication. Mix offset grids with arches and variable spacing.',
1014:'Replication. Expand the same rule to more hatched drawings.',
1015:'Leave mixed fields intact. Alternate ink layouts and add mosaics to simpler fields.',
1016:'Preserve mixed fields and change the grid for triangle motifs.',
1017:'Change the triangular repeats while retaining the broader mosaic rule.',
1018:'Replication. Leave mixed fields intact. Alternate ink layouts and add mosaics to simpler fields.',
1019:'Replication. Preserve mixed fields and change the grid for triangle motifs.',
1020:'Replication. Change the triangular repeats while retaining the broader mosaic rule.'})
def study(i):
 if i==114:return list(bank(i).values())
 if i==115:
  gd=json.loads((root/'iterations/115/graph-diversity.json').read_text())
  out=[]
  for r,g in zip(study(109),gd,strict=True):
   assert r['id']==g['id']
   out.append(dict(r,g=g['features'],nodes=sum(v for k,v in g['features'].items() if k.startswith('node:'))))
  return out
 if i>115:
  b=study(config(i)['detailBase'])
  if config(i).get('subsets'):
   # These banks also include the pixel-identical black-ground cleanup.
   # It must survive the field gate just as it does during seed replay.
   if 577<=i<=580:
    source,fields=config(i)['subsets'][0]
    originals={r['seed']:r for r in b}
    patch={s:r for s,r in bank(source).items() if r['choices']['field'] in fields or r['sha256']==originals[s]['sha256']}
   else:patch={seed:r for run,fields in config(i)['subsets'] for seed,r in bank(run).items() if not fields or r['choices']['field'] in fields}
   for key,rule in config(i).get('motifRules',{}).items():
    patch={s:r for s,r in patch.items() if key not in r['edits'] or
           (('styles' not in rule or (r['choices'].get('marks') or r['choices']['appearance']) in rule['styles'])
            and ((s*0x27d4eb2d)&0xffffffff)/4294967296<rule['rate'])}
  else:patch=bank(i)
  if 'softLight' in config(i).get('tune',{}):
   patch={k:dict(v,style='relief') for k,v in patch.items()}
  merged=[patch.get(r['seed'],r) for r in b]
  if i>=228:
   check_recipe(config(i))
   for r in merged:verify_program(r['run'],r['program'])
  return merged
 if i==110:return list(bank(i).values())
 if i>100:
  b=study(110 if i==111 else 97)
  if i==109:
   from finish_grid import combine
   recipe=config(i)['finish']
   def rules(key):
    return [(next(j for j in range(101,109) if config(j)['finish'].get(key)==v['op']),v['until']) for v in recipe[key]]
   return combine(b,rules('soft'),rules('relief'))
  return [bank(i).get(r['seed'],r) for r in b]
 if i in (91,92):return blend(*config(i)['params'])[0]
 if i in (97,98):
  b=study(84 if i==97 else 93);a=study(92 if i==97 else 94)
  return [v if ((r['seed']*0x9e3779b1)&0xffffffff)/2**32<{'texture':.5,'graphic':.8}.get(r['choices']['appearance'],1) else r for r,v in zip(b,a)]
 if i in (99,100):
  a=bank(99).copy()
  if i==100:a.update(bank(100))
  return list(a.values())
 if i in (93,94):
  a=bank(93).copy()
  if i==94:a.update(bank(94))
  return list(a.values())
 return cohort(i)
def interval(a,b):
 x=np.array([[r['artclip']-s['artclip'],r['nodes'],s['nodes']] for r,s in zip(a,b)])
 rng=np.random.default_rng(8712)
 g,n,k=np.concatenate([x[rng.integers(512,size=(500,512))].mean(axis=1) for _ in range(20)]).T
 return np.quantile(g-2*np.maximum(0,np.log2(n/k)),[.025,.975]).tolist()

@lru_cache(None)
def verify_program(run,program):
 data=json.loads((root/'iterations'/str(run)/program).read_text())
 check_graph(data['genome'],program)

def jumps(j):
 # Count the final edits. The raw variant omits normalization from the
 # same difference construction, without expanding the active library.
 ops={v for k,v in config(j).get('tune',{}).items() if k.startswith('jump-')}
 if 'unscaled' in ops:ops-= {'unscaled','raw','short','long'}
 # Source/mark parameter substitutions are free. Other transformations
 # pay for one new construction each, regardless of variant.
 additions=sum(k.startswith('motif-') and k not in ('motif-cellNetwork','motif-flowLines','motif-tilePaths','motif-lensDepth','motif-lensScale','motif-tubeGrid','motif-tubeWidth','motif-filaments','motif-orbit','motif-trail','motif-chemistry','motif-structure','motif-striation','motif-lightShape','motif-engrave','motif-raking','motif-pressure','motif-fleck','motif-weave','motif-cutInk') for k in config(j).get('tune',{}))
 # All lighting presets share one abstraction. Charge Bristle separately.
 material=config(j).get('tune',{}).get('motif-printMaterial')
 if isinstance(material,dict) and material.get('bristle') and any(material.get(k) for k in ('cast','smooth','matte')):
  additions+=1
 line=config(j).get('tune',{}).get('motif-lineStudy')
 if line in ('newInk','collection','studio','expanded','expandedStudio'):
  additions+=dict(newInk=1,collection=3,studio=5,expanded=2,expandedStudio=4)[line]
 modular=config(j).get('tune',{}).get('motif-modular')
 if modular:additions+=5+(4 if modular in ('mixed','selective') else 0)
 # One treatment is counted by the motif key. Charge other enabled treatments.
 additions+={'select':3,'wide':4,'open':4,'rings':4}.get(config(j).get('tune',{}).get('motif-fieldFinish'),0)
 shape=config(j).get('tune',{}).get('motif-shapeStudy')
 if shape:
  layout=shape if isinstance(shape,str) else shape['layout']
  # A single shape builder was charged above. Include the other active
  # layouts and any new value mapping beyond the existing mark library.
  if isinstance(shape,dict) and shape.get('paper'):additions+=1
  if layout in ('reserve','panels','framing','contrast'):additions+=5
  if layout=='assorted':additions+=4
  if layout in ('collection','posters','inlay'):additions+=3
  if layout in ('collection','posters','inlay') or isinstance(shape,dict) and shape.get('finish')=='block':additions+=1
 paper=config(j).get('tune',{}).get('motif-paperForms')
 if isinstance(paper,dict):
  # The key counts the first layout. Charge additional layouts and the
  # remapped print treatment only if they are reachable.
  additions+=dict(alternating=1,openwork=1,assortment=2).get(paper['layout'],0)
  if paper.get('pool')=='both':additions+=1
  if paper.get('pool')=='both' or paper.get('finish')=='print' or paper['layout']=='assortment':additions+=1
 return len(ops)+additions

for i,note in enumerate([
 'Bloom the flame highlights before adding the textured veil.',
 'Diffuse the flame only, retaining some sharp filaments.',
 'Broaden the existing texture mask transition without blurring either layer.',
 'Place the flame over the texture. Use flame density to fade the edges.',
 'Soften and bloom the flame over the texture with the same density mask.'
],1021):
 notes[i]=note
 notes[i+5]='Replication. '+note

notes[1031]='Use inverse flame density to diffuse faint edges preferentially.'
notes[1032]='Add restrained bloom and a gentler texture transition to selective diffusion.'
for i in (1031,1032):notes[i+2]='Replication. '+notes[i]

notes[1035]='Combine a small amount of diffusion with a softer transition into the texture.'
notes[1036]='Replication. '+notes[1035]

for i,note in enumerate([
 'Mix the spatial veil with the darkness of the colored background.',
 'Increase coverage of the background where dense flame crosses dark pigment.',
 'Multiply the flame aperture by the luminance of the underlying pigment.',
 'Use Soft Light to modulate the background directly with the flame.'
],1037):
 notes[i]=note
 notes[i+4]='Replication. '+note

for i,note in enumerate([
 'Fade flame density inward over a narrow band around the outer envelope.',
 'Deepen and widen the fade while bridging more gaps in the silhouette.',
 'Use a broad transition with a 20% density floor to protect thin forms.'
],1045):
 notes[i]=note
 notes[i+3]='Replication. '+note

notes[1051]='Fade the outer 5% of canvas width, retaining detail in broad interiors.'
notes[1052]='Test a deeper fade centered 8.5% of canvas width inside the flame.'
for i in (1051,1052):notes[i+2]='Replication. '+notes[i]

notes[1055]='Normalize the deep fade so the thickest part of a thin flame stays visible.'
notes[1056]='Normalize an extra-wide fade to preserve small focal forms.'
for i in (1055,1056):notes[i+2]='Replication. '+notes[i]

notes[1059]='Taper additional flame sources, deposited pigment, Physarum, relief height and selected Trace Flow coverage. Keep 48% at the edge.'
notes[1060]='Widen the transition and lower the minimum weight to 18%.'
for i in (1059,1060):notes[i+2]='Replication. '+notes[i]

notes[1063]='Protect geometric relief, stepped inks and black grounds. Use the underpainting to set stroke coverage.'
notes[1064]='Replication. '+notes[1063]

for i,note in enumerate([
 'Replace branch and tile skeletons with shape outlines or isocontours. Rebuild both the stepped fill and the ink path.',
 'Keep the graph and redistribute palette brightness around a light or dark ground with a single contrasting accent.',
 'Vary repeat spacing with a low-frequency curl before dividing the image into flat colors.',
 'Separate curl direction, pigment and stroke coverage. Fade coverage in the low values of the broad pigment field.',
 'Guide pigment deposition with a folded shape or repeated arches.',
 'Quantize the height into five to eight levels before lighting.',
 'Open quiet regions in a print by cutting the pattern with a single broad field.'
],1065):
 notes[i]=note
 notes[i+7]='Replication. '+note

for first,descriptions in [
 (1079,['Preserve brightness ordering while extending the value range.',
        'Reframe the repeated field using a single Möbius transformation.',
        'Use a twisted lattice as the outline for stepped distance regions.']),
 (1085,['Keep stroke direction and assign broad pigment variations.',
        'Guide pigment with a single filled form and deform the resulting wash.',
        'Leave quiet bands across the print using a low-frequency plane wave.'])
]:
 for i,note in enumerate(descriptions,first):
  notes[i]=note
  notes[i+3]='Replication. '+note

for first,labels in [
 (1091,['Grow an isolated loop from a circular seed.','Outline rounded cell islands.','Follow parallel waves with a fine line and stepped fill.','Combine a grid of shapes with contrasting stripes.','Bend flat stripes with a projective transform.']),
 (1101,['Ink a gyroid contour above its distance bands.','Grow curves from a smooth noise contour. Dense growth can fill the frame.','Grow curves from open wave paths. Crowding often destroys the line.']),
 (1107,['Trace an irregular coastline directly.','Reframe a tiled network of curved links.','Bend gyroid contours before drawing the line and surrounding bands.','Reflect a family of curved stripes.','Fold the band pattern into a repeated tile.'])
]:
 for i,note in enumerate(labels,first):
  notes[i]=note
  notes[i+len(labels)]='Replication. '+note

for i,note in enumerate([
 'Shift the repeat center, rotation and tile scale for folded stripes.',
 'Try coastline contours and curved links on existing contour prints.',
 'Mix illustrated paths with original branches and two folded print layouts.',
 'Add optional pigment variation and palette contrast to the mixed collection.'
],1117):
 notes[i]=note
 notes[i+4]='Replication. '+note

notes[1125]='Keep branch drawings, add coastlines and curved links on contour prints, and offset the folded repeats.'
notes[1126]='Also allow broad pigment variation and order-preserving palette contrast.'
for i in (1125,1126):notes[i+2]='Replication. '+notes[i]

for i,note in enumerate([
 'Light the unstepped height under the original flat inks.',
 'Use the continuous field for both pigment and height.',
 'Sweep long brush marks tangent to the underlying field.',
 'Use short, wide dabs with direction set by the field.'
],1129):
 notes[i]=note
 notes[i+4]='Replication. '+note

notes[1137]='Preserve the stepped inks with shallow, less reflective relief.'
notes[1138]='Replication. '+notes[1137]
notes[1139]='Keep the stepped base and brush translucent pigment along the contours.'
notes[1140]='Replication. '+notes[1139]

notes[1141]='Keep 80% of eligible prints flat. Sample Matte Relief (6%), Lit Ink (5%), Soft Relief (4%) or Bristle (5%) once per layout.'
notes[1142]='Replication. '+notes[1141]

notes[1143]='Replace stepped branch drawings with contours around fractures. A slow pigment wash varies the line color over black.'
notes[1144]='Use the distance from the cracks for ink color as well as line placement.'
notes[1145]='Dark contours on paper sampled from the original ink palette.'
notes[1149]='Use washed fracture contours for 70% of eligible branch drawings, retaining the others.'
for src in (1143,1144,1145,1149):
 notes[src+ (1 if src==1149 else 3)]='Replication. '+notes[src]

for i,description in enumerate([
 'Hatch the distance to a growing loop.',
 'Hatch the distance to curved tile paths.',
 'Hatch the distance to a noise contour.',
 'Follow a growing loop with repeating contour bands.',
 'Follow curved tiles with repeating contour bands.',
 'Draw one broad isocontour around the shoreline.'
],1151):
 notes[i]='Keep the original pigment wash. '+description
 notes[i+6]='Replication. '+notes[i]
for i,description in enumerate([
 'Wash uses continuous, slowly changing pigment.',
 'Pool divides the wash into four values.',
 'Ribbon uses a directional wave to move highlights across the page.',
 'Tide colors strokes by distance and a slow wash.'
],1163):
 notes[i]='Fractures, tiles and shorelines with wider spacing on the latter two. '+description
 notes[i+4]='Replication. '+notes[i]
notes[1171]='Draw from fractures (40%), curved tiles (32%) and shorelines (28%). Color independently with Wash (55%), Tide (30%) or Ribbon (15%). Preserve the original fracture drawing for Wash.'
notes[1172]='Replication. '+notes[1171]

notes[1173]='Keep Wash on every eligible drawing. Preserve the original fracture layout 50% of the time, use Knot hatch 30% and Loop hatch 20%.'
notes[1174]='Replication. '+notes[1173]

def build(ids):
 dest.mkdir(exist_ok=True)
 records=[]
 for i in ids:
  a=study(i);base=config(i).get("detailBase",i) if i>=114 else 110 if i in (110,111) else 97 if i>100 else 99 if i>=99 else 93 if i in (93,94,98) else 84;b=study(base)
  m=compare(a,b);m.update(interval=interval(a,b),iteration=i,base=base,note=notes[i],name=config(i)['name'])
  if i>100:
   rules=config(i).get('finish',{})
   additions={v['op'] for rule in rules.values() for v in (rule if isinstance(rule,list) else [dict(op=rule)])}
   m['options']=124+len(additions)
   if i>=114:m['options']+=len(set(config(i).get('detail',{}).values()))
   m['options']+=jumps(i)
   cost=np.log2(m['options']/(129+jumps(base) if i>=126 else 128 if i>=114 else 124))
   m['net']-=cost;m['interval']=[v-cost for v in m['interval']]
  changed=[j for j,(x,y) in enumerate(zip(a,b)) if x['sha256']!=y['sha256']]
  m['changed']=len(changed)
  m['rows']=[{k:r[k] for k in ['id','seed','artclip','nodes','style','flow','run']} for r in a]
  if i>=554:
   from aesthetics import evaluate,compare_styles
   scores=evaluate(a)
   m['aesthetic']=compare_styles(a,b,dict(m,referenceNodes=np.mean([r['nodes'] for r in b])))
   long_reference=226 if config(i)['evaluationStart']==4150001 else 227
   m['aesthetic']['longFloor']=min(compare(a,study(long_reference))['retention'].values())
   print('Style',i,m['aesthetic']['gain'],m['aesthetic']['longFloor'],flush=True)
   for row,w,z in zip(m['rows'],scores['membership'],scores['adjusted'],strict=True):
    row.update(styleZ=float(z),membership=w.round(5).tolist(),dominant=int(w.argmax()))
  records.append(m)
  (dest/f'{i}.json').write_text(json.dumps(config(i),indent=2))
  print(i,m['score'],m['interval'],flush=True)
 (dest/'study.json').write_text(json.dumps(records,separators=(',',':')))
 with zipfile.ZipFile(dest/'replay.zip','w',zipfile.ZIP_DEFLATED) as z:
  for f in (root/'source').rglob('*'):
   if f.name=='library-v6.mjs':
    z.writestr(str(f.relative_to(root)),f.read_text().replace('../../guided-generation.js','./engine/guided-generation.js'))
   elif f.name=='detail.mjs':
    z.writestr(str(f.relative_to(root)),f.read_text().replace('../../black-ground.js','../black-ground.js'))
   elif f.is_file():z.write(f,f.relative_to(root))
  z.write(root.parent/'black-ground.js','black-ground.js')
  z.write(root.parent/'guided-blends.js','guided-blends.js')
  z.writestr('single-pass.mjs',(Path(__file__).parent/'single-pass.mjs').read_text().replace('../../dist/guided-blends.js','./guided-blends.js'))
  for f in ['normalization.json','detail-grid.json','finish-grid.json','style-grid.json','style-selection.json']:z.write(root/f,f)
  # Share identical predictors in the replay download only. Standalone
  # configurations in the interactive report remain self-contained.
  models=set()
  for i in ids:
   recipe=json.loads((dest/f'{i}.json').read_text())
   if 'predictor' in recipe:
    model=json.dumps(recipe.pop('predictor'),separators=(',',':'))
    ref='models/'+hashlib.sha256(model.encode()).hexdigest()
    if ref not in models:
     z.writestr(ref+'.json',model)
     models.add(ref)
    recipe['modelFile']=ref
   z.writestr(f'{i}.json',json.dumps(recipe,separators=(',',':')))
  # Candidate ranking changed when redundant composites were removed.
  # Preserve the exact input to the detail stage for historical development seeds.
  inputs={}
  for r in study(115):
   g=json.loads((root/'iterations'/str(r['run'])/r['program']).read_text())['genome']
   g.get('generationTrace',{}).pop('steps',None)
   inputs[r['seed']]=dict(genome=g,choices=r['choices'])
  (dest/'development.json').write_text(json.dumps(inputs,separators=(',',':')))
  z.write(dest/'development.json','development.json')
  z.writestr('package.json','{"type":"module"}')
  z.writestr('sample.mjs',"""import {convertArchivedBlends} from './single-pass.mjs';
import {sampleDetailed} from './source/detail.mjs';
import {sampleFinished} from './source/finish.mjs';
import {sampleStyle} from './source/sampler-v9.mjs';
import {sampleCandidate} from './source/sampler-v8.mjs';
import {readFileSync} from 'node:fs';
const load=f=>JSON.parse(readFileSync(new URL(f+'.json',import.meta.url)));
const c=load(process.argv[2]??'DEFAULT_ID'),seed=Number(process.argv[3]??c.evaluationStart);
if(c.modelFile)c.predictor=load(c.modelFile);
if(c.iteration>=228)c.convertControl=convertArchivedBlends;
if(c.iteration<226)c.singlePass=false;
const archived=c.detail&&c.evaluationStart===4150001?load('development')[seed]:undefined;
const {genome}=c.detail?sampleDetailed(seed,c,load('normalization'),archived):(c.finish?sampleFinished:c.samplerVersion===9?sampleStyle:sampleCandidate)(seed,c,load('normalization'));
if(c.singlePass)convertArchivedBlends(genome);
console.log(JSON.stringify({format:'prodegal-program',version:2,genome}));
""".replace("DEFAULT_ID",str(report_window.SELECTED if report_window.SELECTED in ids else ids[0])))
if __name__=='__main__':
 build(list(map(int,sys.argv[1:])) or report_window.iterations(root))
 stage(root)
