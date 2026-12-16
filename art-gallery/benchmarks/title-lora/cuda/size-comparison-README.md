# Full LoRA versus Qwen 3.5 2B and 4B

Run: `~/prodegal/runs/size-comparison-v1` on endymion.
Local report: http://localhost:5173/title-lora-size-comparison/

The selected full-run step-800 adapter is merged into the 0.8B language model.
The other models are the original official Qwen/Qwen3.5-2B and Qwen/Qwen3.5-4B
language components. `download_comparison.py` pins the repository commit in each
model's provenance file. No vision encoder is loaded or used. All three models
are rerun under PyTorch CUDA with BF16 weights on the same RTX 3090 at 200 W.
The existing temperature/power monitor stops only this experiment's processes
if the cap changes, temperature reaches 80 C, or monitoring fails.

`compare_sizes.py` uses the prior report's exact 24 test artworks, original
16-title contexts, prompt, three random seeds per artwork, temperature 0.8,
top-p 0.9, top-k disabled, thinking disabled, and maximum 32 new tokens. It does
not trim explanations, reject copies, or retry awkward outputs. The prompt was
used in fine-tuning and is held constant for this comparison; this does not test
the best individually optimized prompt for each larger model.

The same 1,600 held-out title-completion examples measure target-token NLL.
Vocabulary and prompt-token equality are asserted before evaluation. The test
split was previously inspected, but never used to select training checkpoints.
Loss is a style-fit diagnostic, not a measure of artistic quality or novelty.

Timing is warm single-title generation, including prefill and decode, excluding
loading/tokenization; no prefix caching is shared between candidates. A greedy
warmup precedes sampling for each model. Generation length affects timings.
Results are native CUDA measurements, not laptop/WebGPU predictions. The report
shows all 216 outputs, alongside original titles and images, for human review.

Run remotely with `bash ~/prodegal/src/title-lora/run-compare.sh`; this downloads
missing weights and then launches inference through `watch_run.py`. The run
output directory must not already exist, to avoid overwriting prior results.
Build locally with `python3 art-gallery/benchmarks/title-lora/cuda/build_size_report.py`
after copying `evaluation.json` to `../work/cuda-size-comparison-v1/` and writing
`size-assessment.json`. Weights remain ignored by Git. Gallery behavior is unchanged.

## Completed result

All three evaluations completed with exit code 0; no safety stop or host reset.

| Model | Test token NLL | Median seconds/title | Exact bank copies / 72 |
| --- | ---: | ---: | ---: |
| Full LoRA 0.8B | 2.37359 | 0.13826 | 1 |
| Stock 2B | 3.57498 | 0.16480 | 2 |
| Stock 4B | 3.35407 | 0.23739 | 0 |

No sample hit the 32-token cap or added explanatory text. Median generated lengths
(including stop) were 7, 8, and 8 tokens, respectively. Loaded language parameter
counts were 752,393,024; 1,881,825,088; and 4,205,751,296. Peak allocated memory
across test-loss evaluation and generation was 1.71, 3.95, and 8.90 GB; these are
not generation-only memory measurements.

Pinned official revisions:
- 2B: `15852e8c16360a2fea060d615a32b45270f8a8fc`
- 4B: `851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a`

Model sources: https://huggingface.co/Qwen/Qwen3.5-2B and
https://huggingface.co/Qwen/Qwen3.5-4B . The Python Hub metadata request stalled;
the completed download used curl against the same official pinned revisions.
