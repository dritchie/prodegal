# Epoch 10 policy fine-tuning

The first run on endymion is `~/prodegal/runs/rloo.rWm79o`. Its code is in
`~/prodegal/src/rloo.rWm79o`. The frozen starting policy is
`runs/graph15-e10/latest.pt` at step 16834. Each program starts with BOS.
Sampling and training both use temperature 1 with the same grammar masks.
Training uses all generated actions including EOS and dead instructions.
There is no retry or filtering of the model's sampled programs. For a
failed batch the renderer splits the original requests to isolate errors.

## Reward

Use the frozen ArtiCLIP unprojected visual features and regression head at
the original 10x reporting scale. Standardize the raw score by the mean
and standard deviation of successfully rendered calibration draws. No
style adjustment is applied. Diversity uses the mean cosine distance to
the five nearest earlier renders in a FIFO bank of 4096 normalized SigLIP 2
vectors. The bank is frozen within a batch, then updated with successful
renders in draw order. Images are full-frame 192px and both encoders receive
224px images using their respective interpolation and normalization.

From 8192 fresh pretrained draws at temperature 1, use the first 4096
successful renders to seed the bank and the remaining successful renders
to estimate the distance mean and standard deviation against that bank.
Use all successful draws for the median generated node count N0.

    reward = z(raw score) + 0.5 clip(z(distance), -2, 1)
             - 0.1 log2(generated nodes / N0) - 0.1 dead nodes / generated nodes

Invalid draws receive -5. Batches with fewer than 90% successful renders
stop the run for investigation. A separate renderer process protects the
policy CUDA context from assertion failures. A 32-graph group is dispatched
as batches of eight, with a 40s response deadline. On failure, bisect and
retry the same inputs, down to a single graph with a 20s deadline.

## Training

RLOO uses a leave-one-out baseline across 128 draws and sums action log
probabilities per draw. Backpropagate length-bucketed microbatches with a
single optimizer step per rollout. AdamW uses LR 1e-6, zero weight decay
and global gradient norm clipping at 1. There is no KL penalty. For the
first two policies and every tenth policy, measure forward categorical KL
against the masked starting model at sampled prefixes, per action including
forced tokens. The last rollout evaluates step 500 without another update.

## Running on endymion

From ~/prodegal, use a fresh name. Stage the rl_*.py files, rloo.py,
model.py, constraints.py, evaluate.mjs, eliminate.mjs and start_rloo.sh
in src/NAME. Under that directory place dist/ and
benchmarks/typed-grammar/renderer/ from the optimized rendering checkout
with the native growth and fused CUDA extensions. The renderer subprocess
can load kernels.py directly, independently of Transformers. In the first
run's staged renderer, kernels.py was renamed to art_kernels.py and its
imports updated to avoid a conflict before isolating the process. Keep
src/image-dag-review/dist at the same gallery revision for validation.
The original graph15 token schema, ports, node runtime, title-lora
environment, models/quant-artclip and models/neighbor-pinned are required.

Run each phase under src/graph15/watch_run.py with a distinct --name, the
existing 200 W cap and temperature guard. Use tmux for long jobs. For a
fresh run with no previous logs, the following sequential version works.

```sh
set -e
n=$(mktemp -d src/rloo.XXXXXX)
# Stage the files above in "$n" before proceeding.
n=${n#src/}
d=src/$n
r=runs/$n
mkdir "$r"
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages"
python3 src/graph15/watch_run.py --name "$n-cal" envs/title-lora/bin/python -u "$d/rl_policy.py" "$r"
python3 src/graph15/watch_run.py --name "$n-score" envs/title-lora/bin/python -u "$d/rl_rewards.py" "$r"
python3 src/graph15/watch_run.py --name "$n-smoke" envs/title-lora/bin/python -u "$d/rloo.py" "$r" --smoke
bash "$d/start_rloo.sh" "$n" score
```

Scoring can run alongside sampling and resume from completed cal-NN.pt
files. Never combine calibration shards from different sample streams.
A smoke test performs a disposable update on 16 draws with provisional
scales. It checks gradients, initial KL and a weight change. The training
process always reloads the original weights on a fresh run.

The local command `python3 rl_progress.py rloo.rWm79o score5` streams the
first run's metrics and review thumbnails to /graph-training/rloo/.
The dashboard is a snapshot while disconnected. The training job does
not depend on the local viewer. Review samples are the first 24 draws of
the indicated policy. These are independent draws across checkpoints.

## Artifacts and recovery

Policy snapshots are kept at updates 25, 50, 100, 200, 300 and 500. The
latest.pt recovery checkpoint stores weights, optimizer, FIFO bank, step,
and CUDA RNG state at updates 1, 2 and multiples of 5. The raw traces,
per-graph rewards and failures are in batch-NNN.json, indexed by the
policy step before the gradient update. Metrics are appended to
metrics.jsonl. If interrupted, use a fresh watcher name and
`rloo.py RUN --resume` after checking the latest checkpoint and archiving
any later metrics and traces. Keep reference.pt unchanged.

## Overnight extension for rloo.rWm79o

The endymion tmux session rloo_rWm79o-night runs overnight.sh with an
absolute cutoff of December 17, 2026 at 09:50 Eastern. It requires a clean
train-exit.json and the step 300 and 500 snapshots. It starts a separate
watch_run.py job with the same power and temperature checks. All files
are in runs/rloo.rWm79o/overnight and logs/rloo.rWm79o-night*. The original
latest.pt stays at 500. A STOP file in the overnight directory requests a
graceful stop. The outer timeout bounds stalls.

Fresh 512-draw evaluations use the same seed schedule at steps 0, 300,
500 and each later block boundary. The calibration archive stays fixed
for these comparisons. The training archive keeps rolling. Compare
mean training reward in the last 100 updates against the preceding 100.
Require at least 0.01 gain or nonnegative trend plus 0.04 evaluation gain.
The controller also vetoes clear regressions, execution rates below 98%,
large losses in visual spread or distance, or sharp increases in repeated
or low-contrast images or dead code. See overnight.py for thresholds.
These are heuristic stop rules. Review unfiltered galleries before selecting
a policy. No checkpoint is promoted automatically.

Blocks contain 200 updates with guards every 25, recovery checkpoints
every 5 and retained full checkpoints every 100. A block must fit the
remaining time estimate, with an upper bound of step 1700. The local
rl_progress.py command above detects night-launch.log and emits follow.json
when overnight supervision is configured. It can be restarted after a
local disconnect to recover metrics and images from the server.

## Continuation after update 1700

The `--until-stop` mode in overnight.py resumes checkpoint-1700.pt after
checking the recorded decision and contiguous history. It uses the same
200-update review intervals and 25-update safeguards without a time or
update cap. The pre-continuation state is preserved in state-1700.json
on endymion. The current run appends to the overnight directory and
uses the watcher name rloo.rWm79o-continue. The saved step 1700 evaluation
is the comparison point for step 1900. The progress bar indicates the
next scheduled review. The server runs independently of the dashboard.

## Live style diagnostics

style_monitor.py runs in a separate CPU-only tmux session on endymion,
reading snapshots without writing to the policy or optimizer. Stage it under
runs/NAME/styles/typed-grammar/transformer alongside the existing
generator-search/style_encoder.py under runs/NAME/styles/generator-search.
The pinned SigLIP 2 directory must include tokenizer.json, tokenizer_config.json
and special_tokens_map.json. Set PYTHONPATH to tools/quant-packages and use
the title-lora environment. Run from ~/prodegal with runs/NAME as argument.
Use the local command `python3 style_progress.py rloo.rWm79o` to reconnect
the localhost mirror. The sidecar stores its aggregate output in
runs/NAME/styles/summary.json. It ends with the continuation watcher.

The reference is all successful calibration renders. For the training series,
use archived image vectors in insertion order, paired with the corresponding
last 4096 successful training rows. Each new overlapping window is checked
against the prior one for identical overlapping IDs and vectors. Historical
points are limited to retained archives, beginning at 500. The current run
retains a copy of the initial 1715 archive at styles/start.pt. The monitor
takes subsequent snapshots as latest.pt changes. Times between stored
points are interpolated only in the chart. Use raw ArtiCLIP for the top
fifth, soft membership for means and shares, and entropy divided by log(5).
These measurements never affect sampling, reward or stopping rules.

### Mixture-policy DPP

Use DINOv2 base patch means for DPP in actual artwork RL runs. The pinned loader
in `reward_study/online/grammar_dino.py` verifies the weights and configuration
and uses bicubic 224 × 224 inputs. Run `grammar_dino_setup.sh` in the experiment
workspace to populate its cache. Keep the reference center fixed and save its
identity with the run. Stop if the DINO encoder is unavailable. SigLIP2 remains
part of the keeper classifier. The SigLIP2 proxy in the frozen variance study
is for diagnostics only. Recalibrate the DPP scale for the production policy.
