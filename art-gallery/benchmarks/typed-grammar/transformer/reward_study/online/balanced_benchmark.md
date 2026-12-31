# Balanced keeper heads

The study uses the frozen grammar surveys and the two blind studies from the
head benchmark. No new judgments or production model changes are needed.
Run from the online directory. Use a fresh isolated balanced directory under
the remote keeper12088 root. Its parent supplies the pinned TIPS and SigLIP
assets, grammar_patches.py, grammar_dino.py and their dependencies. Keep
the output separate from the active RL model.

1. Stage balanced_extract.py, balanced_fit.py, balanced_blind.py, both
   balanced shell scripts, head_bench_fit.py, head_bench_extract.py,
   rank_solver.py, grammar_bench/split.npz, the three grammar_active*/labels.npz,
   grammar_active3/results.npz and grammar_active3/combo_moe10-0.npz, preserving
   their relative paths. Stage head-bench/old.zip and blind6000/images.zip
   and touch blind.ready only once both transfers have succeeded.
2. Locally run `python3 ../../../portable/watch.py python3 balanced_upload.py`.
   The survey image shards can transfer while extraction is running.
3. In the remote balanced directory, source ../../../../env.sh. Run each of
   these commands under its own supervisor. They wait for preceding outputs.
   - `python ../../../../watch.py bash balanced_run.sh`
   - `python ../../../../watch.py python -u balanced_fit.py`
   - `python ../../../../watch.py bash balanced_finish.sh`
4. Locally run `python3 ../../../portable/watch.py python3 balanced_collect.py`.
   This verifies checksums, saves the weights and regenerates the report.
   For report-only changes run `python3.10 balanced_heads_report.py`.

Each seed repeats positives evenly with a seeded subset taking one extra
copy. The exact full batch is fixed within a fit so L-BFGS sees a deterministic
objective. In the final fit there are 19,212 examples per class. The intercept
correction for evaluation is calculated from unique training labels alone.
The blind data never participate in training, feature centering or selection.
