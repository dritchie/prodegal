# Graph LM, first epoch

The working directory on endymion is ~/prodegal. The run lives in runs/graph15-v1.
The model is a decoder with 8 rotary attention blocks, width 384, 6 heads, tied
embeddings and a 2,560-token context. Seed 361216. Each program has its own
context and contributes one target per token after BOS. Padding contributes
nothing. train.py checks shard digests and the frozen vocabulary before training.
Batches group similar lengths, with shuffled batch order and a 24,576 target
budget before padding. Optimization uses fused AdamW, BF16 autocast and
gradient clipping. best.pt minimizes loss on a fixed 768-graph validation probe.
latest.pt also holds optimizer state for --resume. The last event reports full
validation and test loss for best.pt.

## Reproduction on endymion

Use a fresh run directory and log names for a repeat. The scripts below assume
the original paths, a free GPU under the existing 200 W limit, the title-lora
Python environment, Node 22 on PATH, and the existing data/tokens-v1,
data/quant-adaptive-v1, tools/quant-packages and src/type-only-v1/dist.
For graph evaluation and rendering, copy the current art-gallery/dist JS
modules (including gallery/) to src/image-dag-review/dist. Keep the original
src/type-only-v1 snapshot intact for reproducing older runs.
Copy these scripts and ../../title-lora/cuda/watch_run.py into src/graph15.
Run the training command first. The remaining commands assume successful training.

```sh
python3 src/graph15/watch_run.py --name graph15-v1 -- envs/title-lora/bin/python -u src/graph15/train.py runs/graph15-v1
node src/graph15/ports.mjs
envs/title-lora/bin/python src/graph15/control.py
node src/graph15/evaluate.mjs control
bash src/graph15/finish.sh
```

finish.sh checks the training exit record and samples the selected model on GPU
under the same monitor. sample.py tests the KV cache against full causal logits,
measures validation loss and accuracy by target class, then uses unmasked
categorical sampling with seed 72017. Temperature 1 has 1,024 draws and 0.85
has 512. The first EOS ends a draw. Context overruns count as failures.
The optional --pilot mode uses CPU and a separate directory.

evaluate.mjs decodes the token stream and checks the root, observed train port
domains and seed order. After EOS, eliminate.mjs follows references from the
last artwork, removes dead instructions and remaps indices and seed slots.
The original seed values survive renumbering. Expansion limits apply to the
live graph, which then passes through the gallery validator. The review text
and JSON contain the executable graph. Keep raw/outputs.jsonl for policy
log probabilities. For RL, use generatedNodes for full program cost and
deadNodes for unused instructions. nodes is the retained count. Run
node src/graph15/check_elimination.mjs RUN after evaluation to compare the
saved graph against the unpruned result.
Port profiles approximate types. Rare legal combinations may be rejected and
observed ranges cannot enforce every joint constraint. Learned graphs may share inputs across branches. Seed
slots receive deterministic SHA-256-derived values per draw. review.py renders
each survivor in its own Node process with a 20 s timeout at 192 px. The
success rate includes every draw in the denominator and is resolution-specific.
A successful render can be visually empty or repetitive.

Run progress.py locally during training. For localhost copy review/review.json,
the .webp, .txt and .json files for rendered IDs and raw/tokens.json to
dist/graph-training. Keep weights and training shards on endymion.

## Epochs 2–5

continue.sh uses the existing first epoch's latest.pt and preserves it.
Each subsequent end-of-epoch checkpoint becomes the next parent. Each epoch
reshuffles ties and batches with seed 361216 + epoch − 1. The learning rate
ramps from 0.00008 to 0.00032 in 500 steps then decays on a single cosine
to 0.00002 at the end of epoch five. Full validation and raw sampling use
latest.pt for consistent epoch comparisons. best.pt uses the probe only.
compare_epochs.py stops if neither full validation nor non-number loss
improves by at least 0.0005 over the preceding best in two epochs. The
test set is excluded from this selection. monitor.py streams the table.

During epoch five evaluation a variable-length BF16 prefix comparison
failed (maximum logit difference 0.625). The revised check requires exact
prefix invariance when changing future tokens at fixed shape, plus CPU
FP32 agreement between full, truncated, and cached evaluation. Both passed.
All reported draws use the same unmasked BF16 sampler and seed.

## Epochs 6–9

Run `bash src/graph15/continue.sh 6` on a fresh continuation from epoch five.
The first 500 steps raise the learning rate from 0.00002 to 0.00006.
A four-epoch cosine schedule ends at 0.000005. Monitoring, data, stopping
rule and unconstrained sampling are unchanged. The run reached epoch nine.

## Plateau run

Run `bash src/graph15/continue.sh 10` starting from epoch nine. Keep the
learning rate fixed at 0.000005 and count any decrease in full validation
loss. Stop after two epochs without a new minimum, with epoch 24 as a
backstop. Epoch ten's latest.pt had the lowest full validation loss.
Epochs eleven and twelve both missed it and the run stopped. The probe
is diagnostic only. compare.html samples successful renders at selectable
lengths and temperatures from epochs eight and nine.

## Constrained sampling from epoch ten

Run from ~/prodegal on endymion with the existing data, renderer, model
and port profiles. Use fresh run names for repeats. The control replay
reads the existing deterministic 3,951 train examples. It stops at the first
disallowed token per program. Run one sampling command at a time.

```sh
envs/title-lora/bin/python src/graph15/check_masks.py
envs/title-lora/bin/python src/graph15/check_masks.py --structured
bash src/graph15/constrained.sh
bash src/graph15/constrained.sh structured
```

constraints.py maintains one parser per active sequence and masks logits
before the Gumbel draw. The masks restrict the vocabulary to short references
(512 instructions), 128 seed slots, observed port domains and list sizes.
Ordinary integers use a base-1000 prefix. Floats use bounded big-endian bytes.
Operation availability uses train-observed reference targets. EOS is legal after any complete art or hybrid
instruction, even when unrelated outputs remain. Cycles cannot occur because references always
point backward. Completion within the context and engine acceptance are not
guaranteed. The optional structured variant adds heuristics for layer
ordering and contour parameters. These can exclude legal graphs.
The gallery validators still run before rendering. recover_shared.py replays
historical draws rejected solely for branch sharing, preserving the other
outcomes and the original token streams. The old structured sample set was
generated with additional reference heuristics that have since been removed.
Both runs use latest.pt, seed 72017, and the original temperatures and
batch sizes. Changes in sequence termination and batch pruning can shift
random streams. Compare distributions, not paired draw IDs.

Fluid output types are tracked inside the sampler. Only velocity may feed
flow inputs and velocity operands. Dye, speed and vorticity feed scalar
fields. The opcode, vocabulary, model and context limit are unchanged.
Run `envs/title-lora/bin/python src/graph15/check_fluid_masks.py` from
~/prodegal to replay the original typed samples and check both mask modes
with a small grammar. The replay expects the original epoch ten draw
100-0343 to be rejected. Use check_masks.py for training controls.

## Longer inference context

Use the same checkpoint and fluid-aware sampler for both limits. From
~/prodegal, with the scripts copied to src/graph15 and fresh output paths:

```sh
envs/title-lora/bin/python src/graph15/sample.py runs/graph15-e10 --latest --constrained runs/short
envs/title-lora/bin/python src/graph15/sample.py runs/graph15-e10 --latest --constrained runs/long --extend-context 4096
python3 src/graph15/extended_context.py runs/short runs/long > runs/long/extended-context.json
```

Copy the summary JSON alongside graph-training/extended-context.html locally.
The extension increases the rotary tables and KV cache without changing
training settings or weights. It restores the CUDA RNG state at the old cap
after sampling each batch's extra tokens so later batches retain the original
prefixes. This is a paired diagnostic. The extra draws can reuse random numbers
from the following batch. Check the reported prefix matches before interpreting
per-draw results. No image renderer is involved.

## Runaway analysis

From ~/prodegal with the analysis scripts in src/graph15, use the saved
extended run as RUN. Store analysis products outside the checkout.

```sh
out=$(mktemp -d runs/runaway.XXXXXX)
mkdir "$out/control"
envs/title-lora/bin/python src/graph15/runaway_logits.py "$RUN" > "$out/logits.jsonl"
python3 src/graph15/runaway_report.py "$RUN" data/tokens-v1/vocab.json "$out/logits.jsonl" > "$out/runaway.json"
python3 src/graph15/runaway_slice.py "$RUN" "$out/runaway.json" > "$out/control/outputs.jsonl"
node src/graph15/evaluate.mjs control "$out"
```

Serve runaway.json beside graph-training/runaway.html. The report measures
unmasked CPU probabilities at image roots within the original context.
The slice check uses the first blocked top prediction with probability at
least 0.9. It reindexes references and seed slots for structural validation.
It does not preserve absolute seed values or test rendering. Neither the
sampler nor the training data uses these extracted graphs.

### Pipeline deformation chains

The sampler reads the fixed opcode flags from data/tokens-v1/schema.json.
A pipeline reference to a deformation with _compose requires another
deformation immediately afterward and a terminal map before the list ends.
The same stage may be reused. Test on the saved pre-fix samples with
`python src/graph15/check_chains.py runs/graph15-dce.tFwZh7`. Older programs
can have a trailing continuation flag before an unrelated effect. The JS
decoder treats that boundary as the end of the coordinate chain, leaving
the following stage intact.
