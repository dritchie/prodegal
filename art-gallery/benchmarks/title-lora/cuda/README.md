# Endymion CUDA run

Remote workspace: `/home/dritchie/prodegal` on endymion, reached through
`dritchi1@ssh.cs.brown.edu` then `dritchie@endymion`.

Use the existing NVIDIA driver (560.35.05) with CUDA 12.6 PyTorch wheels. Do not
upgrade the driver, OS, or system CUDA for this experiment. Packages belong in a
project virtual environment; models, caches and run artifacts stay in this tree.
At least 20 GiB free is required before installation/downloads.

- `src/title-lora/`: versioned training scripts copied from this repository.
- `data/`: original bank, immutable pilot split and held-out tokenized examples.
- `data/tokenized/`: full training epochs with independently randomized contexts.
- `models/Qwen3.5-0.8B/`: pinned official base checkpoint, reused from the Mac.
- `envs/`: isolated Python environment.
- `runs/`: adapters, optimizer/RNG recovery snapshots, metrics and configurations.
- `logs/`: setup, smoke-test and full-run logs.

Training starts from the original base, with fresh rank-16 LoRA (alpha 32,
dropout .05), using the pilot prompt and its 800/100/100 artwork split. Each epoch
contains all 16 omitted-title targets for every training artwork: 12,800 examples.
Contexts contain 8–15 siblings, reshuffled per epoch. Only the target and EOS
receive loss. Validation/test examples remain byte-identical to the pilot.
The test set was previously inspected for the pilot; it is not used to select
checkpoints or stopping time in this run.

Initial plan: up to three epochs, effective batch 32, peak LR 1e-4, cosine decay
to 1e-5, gradient clipping 1, full validation every 100 optimizer steps. Stop after
three non-improving checks (after at least one epoch). The measured microbatch is 32, with no gradient accumulation. The sparse vocabulary projection is checked
against dense loss and gradients before training. Best and latest adapters and
optimizer/RNG recovery data are retained. No training is launched before CUDA,
base-weight loading, masking, and finite-gradient checks pass.

The remote loss/gradient and CUDA smoke tests passed. The launched commands are:

```
python src/title-lora/prepare_data.py --epochs 3
python src/title-lora/train_cuda.py --name smoke --smoke-steps 4 --batch 8 --accumulation 1
python src/title-lora/train_cuda.py --name full-lora-v1 --epochs 3 --batch 32 --accumulation 1
```

Do not include `test.json` in training or validation. Keep the existing local
pilot report and gallery unchanged. New review results will be served locally
on the Mac when available.

The full run is launched in tmux session `prodegal-title-full` using `run-full.sh`.
It automatically evaluates the selected adapter, base model, and converted pilot
adapter afterward. All inference comparisons use the same RTX 3090 and sampling
settings. `use_kernels=False` disables Transformers' automatic Hub-kernel path;
the installed FLA package still supplies its optimized CUDA/Triton operations.
Depthwise convolution uses the standard PyTorch implementation. The isolated
stack is PyTorch 2.9.1+cu126, Transformers 5.27.1, PEFT 0.22.0, FLA 0.5.2.
See `requirements-lock.txt` for the complete resolved environment.

The baseline validation loss was 3.66503997 on CUDA versus 3.66500473 in MLX.
The padded sparse/dense loss check agreed exactly; adapter gradients differed
by approximately 1.31% in relative L2 norm under BF16, within the 2% smoke-test
tolerance. No driver, OS, or system CUDA updates were performed.

## Interrupted run and monitored recovery

Endymion abruptly rebooted around December 14, 2026, 22:01 EST. The user did not
initiate it. Accessible system logs end without a normal shutdown sequence or
recorded GPU/OOM error, so the cause is unknown. No driver/OS upgrade or reboot
command was issued by this experiment. The already-installed newer kernel became
active on reboot. The GPU core had last been observed at 72 C at the 350 W cap.

The step-300 adapter and optimizer passed finite-value/integrity checks and were
backed up to the Mac (`work/cuda-recovery-original`, ignored). The user set the
GPU power cap to 200 W. `full-lora-v2` resumes from that checkpoint using
`run-resume.sh`, under tmux session `prodegal-title-retry`. Restoration reproduced
validation loss 2.5213731368 exactly. `watch_run.py` logs power/temperature every
two seconds with disk flushes, terminates this job at 80 C or if monitoring fails
or the cap changes, and never automatically restarts a failed run. Another host
reset means stopping to investigate the machine, not retrying automatically.

Recovery checkpoints now include separate immutable adapter/optimizer bundles
with completion markers and explicit fsync. Original interrupted files are kept.
The 200 W setting remains active unless the user changes it; do not automatically
restore the potentially problematic 350 W setting.

The local progress and final report URL is http://localhost:5173/title-lora-cuda/.
`sync_run.py --run full-lora-v2` copies only metadata/results, never serves model
weights. `remote.py` uses an authenticated gateway master plus astros to access
endymion with the existing remote key. No private keys were copied or agent
forwarding enabled. Brown's gateway can vary; the explicit astros hop avoids
home-directory availability differences among gateways.

## Completed result

The monitored retry completed with exit code 0, stopping after update 1,100
(2.75 epochs) after three validation checks failed to improve. Validation selected
step 800 (2.35813925). The resumed phase took 24.02 minutes; this excludes the
initial interrupted attempt and evaluation. Evaluation also exited successfully.

Same-device merged-BF16 results (RTX 3090, 200 W, 72 samples/model):

| Model | Test token NLL | Median generation | Exact bank copies |
| --- | ---: | ---: | ---: |
| Base | 3.67952 | 0.1590 s | 7 |
| Pilot | 2.79936 | 0.1401 s | 0 |
| Full | 2.37359 | 0.1405 s | 1 |

The selected adapter is in `~/prodegal/runs/full-lora-v2/best` on endymion,
with a local backup under `../work/cuda-full-lora-v2/best`. The merged language
model is `~/prodegal/models/title-qwen0.8b-full-lora-v2-merged` on endymion.
Both adapters passed pre/post-merge validation checks. These are native CUDA
measurements, not estimates for the laptop or browser. The local report contains
24 artworks, all original titles, and every generated candidate, with qualitative
notes in `assessment.json`. Gallery behavior is unchanged. The GPU cap remains
200 W; the earlier reboot's cause is unknown.
