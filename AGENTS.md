# Project workflow

- Deploy completed changes to the existing Site unless the user explicitly says otherwise. This is standing authorization, reaffirmed December 7, 2026.
- Follow the Sites skill and preserve the Site's existing audience and identity in `art-gallery/.openai/hosting.json`.
- Publish from a separate temporary checkout outside this repository, copying the reviewed `art-gallery/` source there. Never initialize a nested Git repository in `art-gallery/`.
- Leave this repository's working changes uncommitted for SourceTree review unless the user requests a commit.
