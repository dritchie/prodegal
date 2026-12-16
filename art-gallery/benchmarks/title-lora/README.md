# Qwen 0.8B title LoRA pilot

Local experiment; does not modify the gallery. Base: official Qwen/Qwen3.5-0.8B,
revision 2fc06364715b967f1860aea9cf38778875588b17. MLX loads its language
component and drops the vision weights. Frozen, unquantized backbone; rank-16
LoRA, scale 2 (equivalent to alpha/r = 32/16), dropout 0.05.

`prepare.py` splits artwork groups before augmentation (800/100/100). Any exact
shared-title components remain together. A preliminary word/bigram TF–IDF audit
found no pair of title pools with cosine similarity >= 0.5; this does not establish
semantic independence. Each artwork supplies 16 examples, each predicting one
original title from 8–15 other original titles in randomized order. The original
title bank is the only training source; accepted model-generated additions are
not included. The split and bank SHA-256 are retained in `split.json`.

Only target text plus the assistant end token receives loss. The native chat
prefix disables thinking. `train.py` projects only supervised hidden positions
through the vocabulary head, checking equivalence to full masked loss before
training. All model layers receive adapters. Gradient checkpointing limits memory.
The validation-selected checkpoint is evaluated on untouched test artworks.
Loss is not an aesthetic score. Titles and images must be reviewed by a human.

Commands (Python 3.12 environment with `requirements-lock.txt`):

```
python download_model.py
python prepare.py
python train.py --smoke --steps 4 --batch 4 --name smoke
python train.py --steps 100 --batch 16 --targets-per-artwork 2 --name pilot
python evaluate.py --run pilot
python build_report.py
```

The first pilot trains two randomly selected targets per training artwork
(1,600 examples, 100 steps), retaining all 12,800 examples for possible later
training. The batch-16 smoke run used about 16 GB and 8.5–13.5 seconds per step
after the first step. See the actual run configuration in `work/pilot/run.json` and the report. Model download
is under `/private/tmp/prodegal-title-lora-model`; generated datasets and adapter
checkpoints are in ignored `work/`. Keep the latter directory to preserve the
trained adapter. Tracked scripts, split, environment lock, and report support
reproduction. Browser deployment/ONNX export is outside this pilot.

Review: http://localhost:5173/title-lora/

## Completed pilot

100 updates completed in 22.2 minutes, with 18.3 GB peak MLX memory. The final
checkpoint was validation-selected. Test loss decreased from 3.6803 to 2.7988.
Among 36 matched samples per model, bank copies decreased from four to zero,
and token-limit failures from one to zero. Human inspection still found malformed
and thematically weak titles; see `assessment.json` and the local report.
The adapter is `work/pilot/best.safetensors` (43.3 MB), with configuration in
`work/pilot/adapter_config.json`. The evaluation-compatible pair is also retained
under `work/pilot/selected/`. These local artifacts are intentionally ignored.

The final validation duration in the original log was a zero placeholder rather
than a separate measurement; report JSON represents it as null. Total wall time
includes that validation. The script now times it separately on future runs.
