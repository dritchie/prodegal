# Image-grounded naming experiment

This experiment is separate from the production naming system and never reads or modifies the saved library. Six fixtures are rendered from actual gallery programs at 448 × 448: four source programs and two hybrids. Seeds and complete recipes are in `fixtures.json`.

Compare Qwen3.5 2B and 4B, quantized decoder/embedding q4 with fp16 vision encoder, in Transformers.js 4.3.2 on WebGPU. Immutable model revisions are recorded in `worker.js` and results. Only one model is resident at a time. The comparison tests direct generation against a single completion that describes visible features first, then generates titles. Observation-first is not a second model or a separate inference pass.

Each run generates three titles per image. Recent titles are included in subsequent prompts to discourage repeated wording and constructions. No grammar templates or likelihood ranking are used. Candidate selection is left visible for evaluation rather than hidden behind an automatic judge. Generation is sampled, so exact output reproduction is not guaranteed. The direct and observation-first conditions each start with empty title history. Prompts and raw outputs are preserved.

Evaluate full batches on:

- Grammar: does each title read naturally as a title?
- Grounding: does it evoke visible features rather than merely repeat the recipe? Metaphors are allowed; invented visible objects are not.
- Evocativeness: is it more interesting than a literal caption or generic art-title cliché?
- Diversity: compare openings, sentence structures, key nouns, and imagery across all six images, not just within one image.
- Runtime: cold load, per-image time, output tokens, failures, and responsiveness. Download size is not peak memory. WebGPU does not expose reliable per-model peak GPU memory; adapter limits must not be reported as model memory use.

The browser worker runs locally. Model files download from Hugging Face and the JS runtime from jsDelivr. Inference does not send images or prompts to either service. The test page POSTs results only to its local benchmark server so they can be reviewed and saved in the repository.

Run `python3 benchmarks/vision/serve.py` from `art-gallery`, then visit `http://127.0.0.1:5173/benchmarks/vision/`. Choose a model to run its two conditions. `browser-results.json` is written after loading and each completed image. Export results also downloads the in-memory result. Stop terminates the worker. Reloading starts a new in-memory benchmark; retain the existing JSON before starting another session.

`make-fixtures.mjs` reproduces the six image files using the app's renderers. It requires sharp in a separate Node environment (`SHARP_MODULE` can point to its absolute ESM/CJS entry). No npm dependencies are added to the app.


## Results and assessment

Completed 48 image/condition cases (six images × eight conditions), with raw outputs and prompts in `browser-results.json`. Conditions crossed 2B/4B, original/short prompts, and direct/observation-first naming. The short observation-first variant uses **two separate calls**: a factual image description, then text-only title writing. Original observation-first uses one completion, as described above.

| Model | Prompt | Direct median | Observation-first median |
| --- | --- | --- | --- |
| 2B | Long, recipe-aware | 2.0 s | 3.0 s |
| 4B | Long, recipe-aware | 3.2 s | 5.2 s |
| 2B | Short, image-only | 2.6 s | 4.1 s |
| 4B | Short, image-only | 4.1 s | 5.8 s |

Cold load was 66.3 seconds for 2B and 132.9 seconds for 4B. Repeat loads from browser cache were 7.6 and 3.2 seconds respectively. These single-session measurements are not general performance guarantees. No reliable peak GPU memory measurement was available. WebGPU reported an Apple Metal-3 adapter with shader-f16 support.

My qualitative preference is **4B with separate observation and writing**, which produced more natural, suggestive phrases, including “The silence between two fading suns” and “Symmetry blooms from a single seed.” It still overuses quiet/silent/dreamlike imagery, exceeds requested lengths, and occasionally hallucinates image details. Long recipe-aware prompts tended to generate technical descriptions; 2B also had repeated or malformed output. No model reliably obeyed all editorial constraints.

These findings support the larger model as a writing prototype, not as an established semantic validator. The sample is small, sampled only once per condition, and prompt refinement used these same images. There is no held-out quality score and no claim that the chosen workflow is universally best. A fresh image set should be used for subsequent tuning or validation.

The read-only comparison report shows all candidates and raw responses. It is published separately; the production naming pipeline, existing titles, feedback, and favorites are unchanged by this experiment. `build-report.mjs` rebuilds the self-contained HTML and raw-results download under `dist/`.


## Metal / djent context follow-up

Two more 4B conditions reuse the **exact six factual descriptions** from the earlier short-prompt, two-step run. The vision step is not rerun, so differences cannot be explained by changed image captions. Text generation remains sampled, without matched random seeds or repeated trials; this is exploratory evidence rather than a controlled estimate of the context's effect.

- Detailed guidance supplies the cover-art use case, metal/djent and low-tuned guitars, plus suggested associations such as weight, tension, dissonance, pressure, and release. This shifted the tone, but strongly repeated those supplied words. Examples: “Fractured Geometry,” “Tension in Static Blue,” and “Repeating S-Shapes Seek Release.”
- Brief context adds only one sentence about the song-cover use case and music to the original short writing prompt. This avoided copying the suggested motif list, but sometimes became literal about bass, chords, or low frequencies and remained verbose. Examples include “A hollow arc hums in static gray” and “Silent gravity bends toward a single curve.”

Each condition proposes three titles for each of six images. The new timings measure **writing only**, since descriptions are reused; do not compare them directly to the previous full two-step times. The default published comparison now places the earlier general-purpose two-step output beside the brief musical-context output. Detailed guidance and every earlier condition remain selectable. Raw responses are preserved, including missed word limits and omitted TITLE labels. Three unlabelled title lines are displayed as proposals without rewriting their wording.

Musical context is useful artistic direction, but this experiment does not establish reliable naming quality. No production naming behavior or saved library data is changed.

The detailed-context condition was rerun after fixing stale browser-result caching. The retained result is that rerun; the brief-context result was preserved. Startup now fetches saved benchmark JSON with `cache: no-store`.


## Short song titles, without genre context

The `song` condition uses the user's approved prompt verbatim, followed only by the same saved factual image description. It asks for three evocative song titles, usually 1–5 words, with varied grammatical structure and a loose connection to visible qualities. There are no genre cues, suggested musical motifs, prior titles, word banks, or title templates. Existing observations are reused, so reported time covers writing only.

All six images returned three plain title lines; all 18 suggestions were within 1–5 words. Examples: “Starlight Drift,” “Eclipse Edge,” and “Frozen Liquid Light.” Brevity improved markedly, but several outputs remain literal descriptions and many use similar noun-phrase structures. This small sampled run establishes prompt adherence, not general poetic quality. Raw responses remain available. The default comparison is the earlier general-purpose two-step prompt versus this new song-title prompt. The main gallery and saved library are unchanged.


## Visual description → creative associations → song titles

The `associations` condition implements three explicit artifacts: a factual image description, a short creative brief containing three imagined scenes/events/emotional situations, and three concise song titles. The factual descriptions are reused unchanged from the earlier 4B image pass to keep the comparison consistent. Two fresh model calls produce the brief and titles. The writing call receives the creative associations, rather than the literal visual description, to avoid returning to a caption. No genre context or title templates are provided.

The intermediate artifact is a concise creative brief, not a transcript of hidden model reasoning. Both call prompts and outputs are preserved. The comparison exposes the brief in a “Creative associations” disclosure and defaults to direct short song titles on the left and association-mediated titles on the right. Timing includes both fresh calls and excludes the reused image-description pass.

Examples include “Shadows Speak,” “Two Hearts Counting Time,” and “Backward Lullaby.” These move further from literal color/shape labels, but the model repeats motifs such as lullabies and still produces occasional awkward constructions. All candidates are shown without manual rewriting or selection. This is another small sampled comparison on the same six images, not an independent validation of poetic quality. Production naming and saved library data remain unchanged.
