# Browser graph sampler

Serve art-gallery/dist on localhost, then open [/graph-model/](http://localhost:5173/graph-model/).
The sample sheet is saved alongside the page. Generating again requires the local
assets described below. No model service is used. The main gallery is unchanged.

## Export

On endymion, from ~/prodegal with export.py copied there, run

```sh
PYTHONPATH=src/rloo.rWm79o envs/title-lora/bin/python export.py runs/rloo.rWm79o 1900 export-1900
```

Copy that directory locally and run from art-gallery

```sh
bash benchmarks/typed-grammar/webgpu/build.sh /path/to/export-1900
```

This copies the original JS codecs into the ignored assets directory and runs
the grammar regression test. The export uses the run's model, ports and token
tables and the preceding rollout for test fixtures. It assumes graph15-v1, tied
embeddings and consecutive layer norm weights and biases.

## Verification and timing

In the page's Chrome console, run

```js
const {check} = await import('./check.mjs')
await check()
await check(true) // force the portable reduction
```

Each check compares nine complete logit vectors in one teacher-forced sequence
against CPU PyTorch with original and FP16-rounded weights, in that order.
The browser accumulates in FP32, caching keys and values for up to 2,560
tokens. The model and KV cache total about 93 MB, excluding browser overhead,
temporary download copies and renderer data. One active generation per worker.

Click **Benchmark 32 seeds** for a fresh timing table and previews. To capture a
replacement gallery.json, run the following in a fresh tab and save the clipboard.

```js
const {review} = await import('./review.mjs')
const result = await review(32)
copy(JSON.stringify(result))
```

The saved run used headless Chrome 159 with GPU enabled on an M1 Max.
Startup includes the local asset fetch, hash check, pipeline creation and a
warm-up step. Sampling includes token readback, grammar masking and sampling
from the entire legal distribution at temperature 1. The renderer worker uses
gallery defaults including GPU simulation preparation. Total times end when
pixels return, excluding thumbnail creation, UI updates, naming and curation.
Rows are sequential with no retries. CPU comparison data in cpu.json used
the same WebGPU sampler with synchronous renderPixels or renderHybrid on the
main thread, without GPU preparation or worker transfers. That run used seeds
1–64. Compare its first 32 rows with gallery.json. Timing differences include
renderer initialization and worker overhead. Localhost startup excludes any
real-world network delay.
