# Project workflow

- Deploy completed changes to the existing Site unless the user explicitly says otherwise. This is standing authorization, reaffirmed December 7, 2026.
- Follow the Sites skill and preserve the Site's existing audience and identity in `art-gallery/.openai/hosting.json`.
- Publish from a separate temporary checkout outside this repository, copying the reviewed `art-gallery/` source there. Never initialize a nested Git repository in `art-gallery/`.
- Leave this repository's working changes uncommitted for SourceTree review unless the user requests a commit.

## Art and design review

- For all future work on this project, sanity-check proposed changes against established art and design principles. Treat ArtiCLIP and other learned metrics as potentially biased and susceptible to reward hacking. A score increase alone never establishes an aesthetic improvement.
- For visual changes, inspect representative outputs and failure cases, using matched before/after examples where possible. Consider composition, hierarchy, balance, contrast, color harmony, rhythm, negative space, coherence across scales and variety across the set. Look for artifacts, including ghosting and detail that obscures structure. Explain material tradeoffs and flag disagreements with the metrics before recommending adoption.
- For generator searches, exclude edits that blend or subtract a warped copy of a field or mask with its unwarped original, including in recombinations of cached results.
- Do not build abstractions that blend parallel results of the same operation with different settings, including through channel readers or masks. Enforce this at construction and test combinations of abstractions. Single operations and serial transformations remain allowed.
