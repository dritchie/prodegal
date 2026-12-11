# Offline aesthetic-model comparison

The static report is `art-gallery/dist/aesthetic-review/index.html`. It contains
240 unfiltered 512px renders: the same 80 consecutive seeds (23101–23180) under
grammars v4, v5, and v6, with zero preference weights. Nothing is fitted to these
images. No Favorites are included. The report does not change gallery generation.

## Reproduce

Run commands from the repository root. The initial run uses an isolated Python
environment and model cache in `/private/tmp/prodegal-aesthetic`. Large models
and upstream code are deliberately not committed or uploaded with the report.

```sh
node art-gallery/benchmarks/aesthetic-review/render.mjs
```

Install the versions in `requirements-lock.txt` into a virtual environment.
Prepare a model asset directory containing:

- `APDDv2/`: https://github.com/BestiVictory/APDDv2 at revision
  `41e006b9f1a8d2499f3c77a5355145e25c09a602`.
- `artclip-score.pth`: the authors' `1.Score/ArtCLIP_reg_weight--e4-train0.4393-test0.6835_best.pth`
  from their linked Google Drive archive, ID `17DFyXCY2rzIlonKwzGIbvJDoCRJEEWM_`.
  The first run extracted this complete entry from the partially downloaded ZIP
  and verified its uncompressed size and ZIP CRC, avoiding unused attribute models.
- `v25/`: model and processor saved using the published package's
  `convert_v2_5_from_siglip()`, then `model.save_pretrained(...)` and
  `processor.save_pretrained(...)`. This uses `google/siglip-so400m-patch14-384`
  and the authors' aesthetic head. Exact converted checkpoint SHA256 is recorded.

Run these **sequentially**, with image rendering/downloads finished:

```sh
python art-gallery/benchmarks/aesthetic-review/score.py artclip --report art-gallery/dist/aesthetic-review --assets /private/tmp/prodegal-aesthetic
python art-gallery/benchmarks/aesthetic-review/score.py v25 --report art-gallery/dist/aesthetic-review --assets /private/tmp/prodegal-aesthetic
node art-gallery/benchmarks/aesthetic-review/assemble.mjs
```

`score.py` defaults to `--device mps` and fails explicitly if Metal is unavailable.
Use `--device cpu` only for an intentionally labeled CPU run. All models use
float32 and batch size 1. Each runs in its own process. Timing includes image
decode, official preprocessing, transfer, inference, and synchronized readback.
Loading from local weights and three warmup images are measured separately.
Downloads, CPU parity checks, hashing, and serialization are outside inference
timing. Four CPU threads are used for each model.

RSS and Metal driver/tensor allocation are sampled every 20ms and after each
image. Peaks are sampled, not an allocator-level high-water mark; brief transient
peaks may be missed. Unified-memory counters overlap and must not be summed.
No system-wide peak is claimed. Timing is an observed laptop run, not an isolated
laboratory benchmark. Background apps can affect it.

ArtCLIP uses the authors' modified, **unprojected** ViT-B/16 visual output and
trained regression head, loaded strictly from the overall-score checkpoint. The
unused text encoder is omitted. Scores are multiplied by 10 exactly as in the
authors' demo. V2.5 uses the original package and saved preprocessing unchanged.
No score clipping or calibration is applied. ArtCLIP preprocesses to 224px and
V2.5 to 384px; the benchmark compares each model's native scoring pipeline.

The assembler checks complete ID coverage, finite scores, original PNG hashes,
valid graph downloads, and repeat/CPU parity checks. Ranks average exact ties.
Disagreements are differences of global rank percentiles, not raw score differences.
The Spearman statistic describes model agreement, not correctness.

## Inspect

Serve `art-gallery/dist` and open `/aesthetic-review/`. The report also works as
a local file because its data is loaded by script rather than fetch. All
images and downloadable graphs are self-contained relative assets. Sorting,
filtering, pagination, side-by-side rankings, hiding scores, and CSV export
operate locally. Report browsing never updates gallery preferences.

## Size-adjusted model rankings

For each model, the difference is its actual score minus its own size-bin mean.
All models share the same bins. Eight
approximately equal-count bins target 30 graphs each for this 240-image sample.
Identical node counts are never split: dynamic programming chooses contiguous
size groups that minimize the sum of squared deviations from the target count.
The target sample is included. Baselines pool all versions and stay fixed under
UI filters. Cards show bin number, reference mean, sample count, and node range.
This is a descriptive residual, not a z-score or significance test. CSV exports
include the bin, baseline, and range.

## Additional AVA models

NIMA (`nima`, Inception-ResNet-v2), MUSIQ (`musiq-ava`), and TOPIQ
(`topiq_iaa`, Swin) use IQA-PyTorch's AVA aesthetic checkpoints. These are
photographic-aesthetics comparators, not validated judges of procedural art.
The existing ArtCLIP/V2.5 measurements are preserved. The additional environment
is recorded in `requirements-pyiqa-lock.txt` (the original environment remains
recorded in `requirements-lock.txt`). Use separate environments to reproduce them.

Set `HF_HOME` and `TORCH_HOME` beneath your asset directory. Before timing, run:

```python
import pyiqa, torch
for name in ['nima', 'musiq-ava', 'topiq_iaa']:
    metric = pyiqa.create_metric(name, device='cpu')
    torch.save(metric.net.state_dict(), f'/path/to/assets/{name}.pth')
```

This downloads/caches pretrained weights and saves a complete inference-state
snapshot. Each benchmark strictly reloads that snapshot and records its SHA256.
Run `score.py` separately and sequentially for `nima`, `musiq`, and `topiq`, using
the same `--report` and `--assets` arguments above. Set `HF_HUB_OFFLINE=1` for
these timed runs. Inputs are RGB tensors; native model preprocessing handles
normalization, resizing, and multi-scale patches. No external resize is added.
Then run the assembler. Every model gets raw and size-adjusted ranks; pair
selectors control side-by-side rankings and percentile disagreement.

Artwork details include a lazily generated graph screenshot using the gallery's
existing graph renderer. Clicking it opens `graph-editor/?experiment=<id>`.
That editor loads the original saved graph and does not overwrite the regular
editor draft or the experiment; Save JSON downloads any edited graph separately.
Graph previews require serving the report over HTTP (ES modules and workers).
