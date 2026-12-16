# Expanded, directly authored title pools

User authorized step 1: train the existing rank-16 LoRA with new authored titles,
rotating a separate target and shuffled subsets of exactly 16 inputs. Qwen 4B is
ONLY a comparison model, never a source for additions. An initially launched
Qwen draft job was stopped before training; its artifacts are quarantined under
ignored `work/excluded-qwen-drafts` locally and `data/excluded-qwen-drafts` on
endymion. No authoring agent sees those artifacts. Active scripts do not read them.

Three explicitly authorized agents author two new titles each for all 800 training
and 100 validation artworks, directly from each original 16-title set. The 100
test artworks receive no additions. Agent source outputs and the audit are retained.
Agents read every source set and self-review; the primary agent spot-checks and
reviews audit flags. This is assistant editorial review, not user approval of each
title. `audit.py` checks membership, schema, exact bank/global duplicates, length,
and close rewrites. Near-copy flags require editorial disposition.

Each pool has 18 titles. For each training example, choose a target and sample
16 of the other 17, then shuffle. Per artwork and epoch: four original targets
(rotating across epochs) and four new-target examples (each addition twice).
One new-target example uses exactly the original16 as context, in shuffled order.
This gives 6,400 examples/epoch, half with new targets. Random contexts are
resampled each epoch. The target is always excluded; only answer+EOS receive loss.

Continue the selected step-800 adapter from full-lora-v2, keeping rank16/alpha32/
dropout .05 and 10,822,656 trainable parameters. Reset optimizer for a conservative
2e-5 peak learning rate, 20-update warmup and cosine decay to2e-6, batch32, up to
three epochs. Validation every100 updates; stop after three nonimproving checks.
Fixed expanded validation uses800 examples, balanced original/new targets, and
selects checkpoints. Original validation loss is reported separately as a
regression check. Training never reads test data. The initial adapter is eligible
as step0 if no update improves validation. The 200W monitor and80C cutoff remain.

Compare baseline0.8B, expanded0.8B, stock4B on48 test artworks, using three titles
each. First24 match the prior report, next24 were not in its sample. All generations
use original16-title contexts only, the prior prompt, matching seeds and sampling,
and native BF16 CUDA. No gallery integration or deployment occurs in this task.

## Completed outcome

Training completed 600 updates in23.90minutes; expanded validation selected step400
(2.53785119 vs initial3.24535571). Original validation changed from2.35801045 to
2.52264968. Same-device evaluation completed144samples/model on48testartworks.
Original test NLL: baseline2.37359, expanded2.51872, stock4B3.35407. Median title
times:0.14041s,0.15873s,0.24106s. Exact original-bank copies:2,2,0. Exact authored-
addition copies:0for all. All stopped without reaching the token cap.

Qualitative outcome is mixed; retain previous adapter as recommended baseline.
Details and failures: assessment.json and http://localhost:5173/title-lora-expanded/ .
All authored additions: http://localhost:5173/title-lora-expanded/training-titles.html .
New titles average8.15words vs5.56in original source sets; generated titles average
6.71words vs5.78for baseline. This is a material style/length tradeoff.
Selected adapter: ~/prodegal/runs/expanded-authored-v1/best (also backed up locally
under ../work/cuda-expanded-authored-v1/best, ignored). Merged model:
~/prodegal/models/title-qwen0.8b-expanded-authored-v1-merged . Gallery unchanged.
