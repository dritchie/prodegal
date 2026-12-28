# Portable GPU setup and recovery

Use a private Linux x86-64 account with an NVIDIA GPU supporting BF16, a compatible driver, CUDA 12.6 toolkit, a C++17 compiler, Python 3, curl, tar, xz and tmux. The current bundle targets PyTorch 2.9.1 cu126 and Node 22.16.0. The installer uses a project-local Python 3.12 environment. No driver, system package, or historical run directory is modified. The tested scope is the v2 corpus, rendering, tokenization, and supervised graph training. Historical RL evaluation scripts still have their original model dependencies.

## Laptop and GPU

Run python3 bundle.py here to build runtime/metadata/gpu-source.tar.gz. Copy to an empty private GPU workspace, check the printed SHA-256 and unpack there. Work from benchmarks/typed-grammar/portable. Kalachakra uses ~/prodegal as its workspace. State holds disposable tools and logs. Keep runtime for recovery.

```sh
mkdir -p state
tmux new-session -d -s setup 'python3 -u watch.py bash bootstrap.sh >>state/setup.log 2>&1'
# After setup finishes and the native check passes
tmux new-session -d -s test 'source env.sh; python -u watch.py python -u exercise.py >>state/test.log 2>&1'
```

exercise.py uses only disposable fixtures. Use one production stage at a time after inspecting the preceding stage. Each process must exit successfully. For a given stage use the following, replacing generate with filter, tokens, or train as appropriate.

```sh
tmux new-session -d -s generate 'source env.sh; python -u watch.py python -u pipeline.py generate --workers 15 >>state/generate.log 2>&1'
```

Train one epoch at a time with train --epoch 1, train --epoch 2, etc. Each resume reads its own latest.pt with optimizer and epoch, and checks the vocabulary and dataset digest. To interrupt, send Ctrl-C to the session. After host reboot relaunch the same supervised command. A locked directory blocks overlapping production stages. No replacement is admitted without the same exact uniformity check. A fresh generation uses a million draws and the filter runs through one million accepted outputs. Preserve raw and filtered shards together. Never graft old filter reports onto a fresh corpus using ID alone.

tokens.py encodes the existing lossless language with one operation token per form, reserves pad and bos, and hashes graph IDs for a 98/1/1 train/validation/test split. It builds a sorted vocabulary from observed tokens and rounds context up to a multiple of 16, at least 2,560. This is pretraining input, not a constrained decoder. Inspect length and vocabulary statistics before starting a full run. No examples are silently truncated. Tokenization can be rerun on interruption. Use the same source bundle for recovery.

## Automatic backups

Run python3 install_backup.py on the Mac once. For a new machine run python3 install_backup.py SSH_ALIAS '~/prodegal/benchmarks/typed-grammar/portable/runtime'. The two Brown hosts use the project relay. Other names must be SSH aliases with working batch authentication. Endymion uses the legacy root ~/prodegal instead. Login agents run every 15 minutes while the laptop is awake and logged in, retrying failures with backoff. The remote pull and Dropbox copy have independent schedules. Check state/backup.log and state/HOST.log. Stop an agent with launchctl bootout gui/$(id -u)/org.prodegal.research-backup or the corresponding .HOST label.

The SSH mirror reads completed filenames, verifies transfer hashes, and atomically replaces local files in runtime/mirrors/HOST. New hosts include graphs, refill192, filter192, tokens, training, metadata and environment.txt. The legacy collector selects the v2 dataset and reference, best, latest and rolling checkpoints from graph15, keeper and rloo runs. It does not copy arbitrary home directories, system environments or every historical checkpoint. A checkpoint overwritten between polls may never be seen. Keep milestones under unique filenames.

The Mac writes one research snapshot to `~/Brown Dropbox/Daniel Ritchie/Prodegal research backups/`. It keeps saved ballots and their graph and study records, training datasets and splits, model weights, checkpoints, experiment settings and selected GPU mirror data. Export browser votes into the study directories to include them. The job does not scan browser storage or Downloads.

Git supplies committed source and AGENTS.md. In the research directories, the backup keeps source edits and scripts whose contents are absent from the current commit. Rendered images, resized encoder ZIPs, feature caches, compiled source bundles, refill requests, graph-render progress and corpus dashboards are excluded. Rebuild these from the corresponding code, graphs and datasets after recovery. Generated pixels may differ across renderer versions. The backup uses file size and nanosecond mtime to detect changes, SHA-256 to verify each new packed file, and one completed snapshot. Each successful run removes older indexes, partial snapshots and obsolete packs after checking the replacement. Unchanged packs are reused. Shared packs are rewritten when a member changes or disappears. Local deletions propagate to the next backup. Allow temporary space for replacement packs. Protect the folder as private data. A local read-back cannot certify cloud upload. Confirm sync in Dropbox before retiring a device.

## Restore into an empty directory

Use a completed snapshot in snapshots/, avoiding names with -partial. Keep all packs. From the backup folder, using Python 3 on macOS or Linux, run the following with the chosen file name. Without --restore this checks hashes only. Older .json indexes are also supported.

```sh
python3 restore.py --snapshot snapshots/NAME.json.gz --restore /tmp/recovered-prodegal
```

To restore only the GPU files add --prefix art-gallery/benchmarks/typed-grammar/portable/runtime/mirrors/kalachakra/. Copy the contents of that restored subdirectory into runtime in a clean GPU setup. A snapshot taken during writes may be between shard commits. Confirm each metadata file has its matching payload and digest, and rerun the supervised stage. Do not replace the live tree until verified. For historical ballots, restore the online and gallery data together. Match graph IDs, regenerate images and check their hashes against the study before reusing votes.

### Kalachakra corpus run

The December 24 regeneration uses the existing source bundle on Kalachakra. Multiple Node workers crashed under the original 28-worker setup. The clean run uses the 16 efficiency cores reported by /sys/devices/cpu_atom/cpus on this particular host. The earlier partial output is outside runtime. Resume the production stages from the portable directory if the session is lost, using the same working directory and CPU affinity. Check for an existing session before relaunching.

```sh
tmux new-session -d -s corpus-verified 'source env.sh; taskset -c 16-31 python -u watch.py python -u pipeline.py generate --workers 16 >>state/verified.log 2>&1 && taskset -c 16-31 python -u watch.py python -u pipeline.py filter >>state/filter.log 2>&1'
```

The laptop feed runs with `python3 watch.py python3 ../language/filter-status.py --kalachakra` in this directory. It writes under graph-render/data/kalachakra so the Endymion snapshot is preserved. Open /graph-corpus/ during generation and /graph-render/ for filtering on the local server.

### Recovered prefix on Kalachakra

The current run has metadata/resume.json. Preserve runtime/metadata, filter192/archive and the committed shards together. The 93,146 discarded RGB records came from Endymion. validate_history.py checked two recorded solids and two other IDs per original shard on the new GPU. recover.py --prepare was run once with the main renderer stopped. Do not run preparation again on a live run.

The main pipeline now processes IDs from 612000 and waits for metadata/verified-prefix.json before using replacement shards. A separate worker rebuilds the first 612 reports in order, verifying original hashes and rerendering unknown cases with growth, flame or hyperbolic mapping. Until the count reaches 300 failures across the prefix, 518,554 historical acceptances are provisional. This audit cannot establish individual equality for missing execution-error IDs. If a mismatch occurs, inspect state/recover.log before intervening. To resume missing sessions only, from the portable directory on this host use

```sh
tmux new-session -d -s corpus-tail 'source env.sh; taskset -c 16-31 python -u watch.py python -u pipeline.py filter >>state/tail.log 2>&1'
tmux new-session -d -s corpus-recheck 'source env.sh; cd runtime; taskset -c 16-31 python -u ../watch.py python -u ../recover.py >>../state/recover.log 2>&1'
```

### Numerical representation pilot

The numbers-compare session launches only after the accepted corpus and historical recovery are complete and the production pipeline lock is released. It does not start production pretraining. Resume a missing session from the portable directory on Kalachakra with

```sh
cd runtime
tmux new-session -d -s numbers-compare 'source ../env.sh; taskset -c 16-31 python -u ../watch.py python -u ../numbers_job.py >>../state/numbers.log 2>&1'
```

Use training/numbers in runtime as the experiment directory. Only rerun with unchanged code and input in the same directory. Numbered IDs are sampled from accepted ordinary and targeted draws separately. Each stratum uses a deterministic 90/5/5 split. All heads use the same graph order, 32 graphs per optimizer update, with microbatches for longer sequences. Three epochs are compared using structural validation NLL. The byte control uses the original lossless tokens. The other three use a training-only median and 5th to 95th percentile spread to transform each real-valued field to a bounded interval. Input uses features of the bin midpoint or the sampled continuous value. Output uses a categorical distribution over 256 bins, a normalized squared degree-16 complex Fourier polynomial on the same grid, or a mixture of eight truncated logistic densities. These are experimental representations. Retain the original lossless corpus.

The conditional gradient probe fixes 64 held-out prefixes and varies one scalar per graph with eight independent groups of eight draws. The score is negative absolute normalized scalar error. The paired gain is evaluated on the same prefixes used to estimate a small normalized step. This is a numerical sensitivity test only. The image evaluation includes masked autoregressive draws, execution, operation coverage, nearest-neighbor thumbnail distances and matched rounding comparisons at 192 px. The mirror publishes results to /graph-numbers/. Failed draws count toward the denominator. Inspect actual images and deployment needs before selecting a representation.
