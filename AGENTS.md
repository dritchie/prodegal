# Project workflow

- Whenever the user asks to start a long-running job, wrap it in a supervisor script that checks for failures and automatically restarts the job. Verify successful completion, resume from durable checkpoints where available, log failures and retries, and back off between repeated failures. Respect intentional pauses and stops.

- For every new training experiment, atomically save a rolling, resumable checkpoint (weights, optimizer and any other state needed to continue, including step). Include it in the supervised local mirror and Brown Dropbox research backup. For portable runs in runtime/scratch/<study>/<run>/, create .backup-latest beside latest.pt and keep required configuration and inputs recoverable. For other layouts, explicitly extend the mirror. Verify a restore and report any unverified remote or Dropbox transfer. Keep numbered snapshots out of the rolling backup.

- Keep generated previews, replay files, measurements, datasets, caches and checkpoints out of Git. For each new report or experiment, add scoped ignore rules with the generator and verify with `git status --short --untracked-files=all` and `git check-ignore`. Preserve authored viewers, working inputs, reference sets and runtime dependencies.

- Serve completed changes locally and provide localhost links for all work, including the main gallery and review reports. Do not deploy to the Private Site unless the user explicitly requests deployment. This supersedes the previous standing deployment authorization (December 14, 2026).
- If deployment is explicitly requested, follow the Sites skill and preserve the Site's existing audience and identity in `art-gallery/.openai/hosting.json`. Publish from a separate temporary checkout outside this repository, copying the reviewed `art-gallery/` source there. Never initialize a nested Git repository in `art-gallery/`.
- Leave this repository's working changes uncommitted for SourceTree review unless the user requests a commit.

## Art and design review

- Render every new preference comparison at the gallery’s full native resolution (currently 900×900). Use those images for both the grid and inspection. If a candidate cannot be rendered at full resolution, replace it within its sampling quota. Never upscale a preview to fill a ballot.

- For all future work on this project, sanity-check proposed changes against established art and design principles. Treat ArtiCLIP and other learned metrics as potentially biased and susceptible to reward hacking. A score increase alone never establishes an aesthetic improvement.
- For visual changes, inspect representative outputs and failure cases, using matched before/after examples where possible. Consider composition, hierarchy, balance, contrast, color harmony, rhythm, negative space, coherence across scales and variety across the set. Look for artifacts, including ghosting and detail that obscures structure. Explain material tradeoffs and flag disagreements with the metrics before recommending adoption.
- For generator searches, exclude edits that blend or subtract a warped copy of a field or mask with its unwarped original, including in recombinations of cached results.
- Do not build abstractions that blend parallel results of the same operation with different settings, including through channel readers or masks. Enforce this at construction and test combinations of abstractions. Single operations and serial transformations remain allowed.
- Learned graphs may share branch inputs. Do not apply the generator-search branch restrictions to learned graph decoding or evaluation.
- For every future artwork RL training iteration, report image and graph trends. Inspect the highest and lowest aesthetic scores from unfiltered draws using the head used during training. Compare with earlier checkpoints and pretraining, quantify over- and under-representation, and check for repetition, lost variety, artifacts and disagreement with human votes. Run the trends report through online/freeze_blind.py and online/blind_results.py, and link trends.html?step=<step> after voting to preserve blinding.

## Generator search retention

- For every future search, keep and publish only the previous baseline and the new experiments from the current search cycle. At the start of a new cycle, set the report window in art-gallery/benchmarks/generator-search/report_window.py to the accepted baseline and first new iteration. Continue the same window across follow-ups in that cycle.
- Build the report from that window, including only the assets needed to inspect and replay its outputs. Do not upload old reports, archived candidates or unrelated experiment banks. Preserve dependencies of retained draws, including shared graphs. Do not delete user archives or working inputs.
