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
domains, seed order, expansion budget, reachability and gallery validators.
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
Operation availability uses train-observed reference targets. The set of
unconsumed nodes controls EOS. Cycles cannot occur because references always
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
