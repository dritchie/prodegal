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

Run python3 install_backup.py on the Mac once. For a new machine run python3 install_backup.py SSH_ALIAS '~/prodegal/benchmarks/typed-grammar/portable/runtime'. The two Brown hosts use the project relay. Other names must be SSH aliases with working batch authentication. Endymion uses the legacy root ~/prodegal instead. Login agents run every 15 minutes while the laptop is awake and logged in, retrying failures with backoff. The remote pull and Drive copy have independent schedules. Check state/backup.log and state/HOST.log. Stop an agent with launchctl bootout gui/$(id -u)/org.prodegal.research-backup or the corresponding .HOST label.

The SSH mirror reads completed filenames, verifies transfer hashes, and atomically replaces local files in runtime/mirrors/HOST. New hosts include graphs, refill192, filter192, tokens, training, metadata and environment.txt. The legacy collector selects the v2 dataset and reference, best, latest and rolling checkpoints from graph15, keeper and rloo runs. It does not copy arbitrary home directories, system environments or every historical checkpoint. A checkpoint overwritten between polls may never be seen. Keep milestones under unique filenames.

The Mac archives local research files, votes, images, source and remote mirrors to Prodegal research backups in Brown Google Drive's My Drive. The backup uses file size and nanosecond mtime to detect changes, SHA-256 to verify each new packed file, and immutable packs with versioned indexes. Deleting a local file does not prune history. There is no automatic retention limit. Monitor quota. Protect the folder as private data. A local read-back cannot certify cloud upload. Confirm sync in Drive before retiring a device.

## Restore into an empty directory

Use a completed snapshot in snapshots/, avoiding names with -partial. Keep all packs. From the backup folder, using Python 3 on macOS or Linux, run the following with the chosen file name. Without --restore this checks hashes only. Older .json indexes are also supported.

```sh
python3 restore.py --snapshot snapshots/NAME.json.gz --restore /tmp/recovered-prodegal
```

To restore only the GPU files add --prefix art-gallery/benchmarks/typed-grammar/portable/runtime/mirrors/kalachakra/. Copy the contents of that restored subdirectory into runtime in a clean GPU setup. A snapshot taken during writes may be between shard commits. Confirm each metadata file has its matching payload and digest, choose an earlier snapshot if needed, and rerun the supervised stage. Do not replace the live tree until verified. For historical ballots, restore the online and gallery directories together and match graph IDs and image hashes within each study.
