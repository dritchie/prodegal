# Preference-guided visual review

Render consecutive seeds using the actual CPU renderer, with zero preference weights:

```sh
node art-gallery/benchmarks/guided-review/render.mjs /tmp/guided-before 1001 24 240 ../../dist/guided-generation-v1.js
node art-gallery/benchmarks/guided-review/render.mjs /tmp/guided-after 1001 24 240
node art-gallery/benchmarks/guided-review/render.mjs /tmp/guided-validation 4001 24 280
node art-gallery/benchmarks/guided-review/publish.mjs /tmp/guided-before /tmp/guided-after /tmp/guided-validation art-gallery/dist/guided-review
```

Outputs retain every image, graph, choices, render duration, and a six-column contact
sheet. No reranking, rejection, or preference training occurs. The published panel
compares the original grammar with the final implementation and includes an untouched
seed range rendered after tuning. Iteration batches used seeds 1001–1024,
2001–2036 and 3001–3036. Visual review prompted stronger ground/mark contrast,
denser continuous strands, bounded material shading, distance-based treatment of
sparse geometry, and a correction to excessive chromatic displacement.

Continuous palette review (grammar v3):

```sh
node art-gallery/benchmarks/guided-review/render.mjs /tmp/palette-art 6001 24 280
node art-gallery/benchmarks/guided-review/palette-review.mjs /tmp/palette-art art-gallery/dist/palette-review
```

The palette review includes every one of 120 prior/preference draws and a fresh
unfiltered artwork batch. Tuning used seeds 5001–5036; validation uses 6001–6024.
