# Native growth

Run these commands in the renderer directory using the Python environment
that will render the graphs.

```sh
python build_growth.py
python growth_check.py
```

This uses the installed PyTorch wheel's pybind11 headers, Python development
headers and a C++17 compiler. Linux needs OpenMP (tested with GCC 11).
Apple Silicon uses Clang and Grand Central Dispatch. Set CXX to select
the compiler. No CUDA toolkit or PyTorch C++ library is needed.

The extension is built in place with the host CPU's instruction set.
Rebuild on each machine and after changing Python, the build options or
growth.cpp. Restart existing Python processes and renderer workers to pick
up a new binary. The generated shared object is ignored by Git. If absent,
the renderer uses its serial Python implementation. Import errors in a
present extension are surfaced.

## Execution

Both graph growth and hybrid growth go through structures.growth_lines.
Python prepares the initial paths once, including the gallery's seeded ring
angles or arc-length resampling of input contours. The native loop releases
the GIL, builds the spatial index, samples guides and velocities, calculates
forces, moves points, subdivides curves and retains history. Rasterization
remains on the selected PyTorch device.

The grid groups neighbors into contiguous arrays. Seeded contours visit
buckets in row order. Rings visit neighbors by ascending point index.
The SIMD kernel computes independent forces in parallel, then accumulates
them in that exact order. Each point reads an immutable snapshot while
writing its own next position. The thread barrier precedes subdivision,
so new vertices consume their random numbers and the shared point budget
in curve order. Do not enable fast math or floating-point contraction.

## Controls

Set these environment variables before the first render and before starting
the CPU worker pool.

| Variable | Default | Behavior |
| --- | --- | --- |
| PRODEGAL_GROWTH_THREADS | 4 | Per growth job. 1 runs single-threaded, 0 forces the Python reference. Fewer than 1,024 points always use one native thread. |
| PRODEGAL_GROWTH_LANES | 0 | Automatic. Use 1 for scalar, 2 for NEON, 4 for AVX2, 8 for AVX-512. Check compiled options with `python -c "import _growth; print(_growth.widths)"`. |

The automatic vector width prefers AVX2 on endymion and NEON on Apple
Silicon. Four threads share the host with other DAG jobs. The worker count
and the growth thread limit are independent. With four renderer workers,
up to four large growth jobs can each request four threads. Reduce the
limit when sharing cores with a training input pipeline.

The Python reference also handles nonstandard repulsion radii below 0.001
to bound dense-grid memory. The current generator uses 0.015 to 0.04.

## Reproduction

Generate the prepared bundle as described in README.md. Transfer it and the
renderer source to the benchmark host, build the extension there and run
the following commands in a fresh results directory with the scripts.

```sh
python growth_bench.py native3090.pt timings.json
PRODEGAL_GROWTH_THREADS=0 python dag_bench.py native3090.pt python.json
PRODEGAL_GROWTH_THREADS=2 python dag_bench.py native3090.pt threads2.json
PRODEGAL_GROWTH_THREADS=4 python dag_bench.py native3090.pt latest.json
PRODEGAL_GROWTH_THREADS=8 python dag_bench.py native3090.pt threads8.json
```

The isolated benchmark checks every segment against Python for each tested
thread count and vector width. The CUDA benchmark uses the same prepared
programs and the same four spawned workers for all configurations. Copy
the five JSON files to one local directory and run
`python growth_report.py DIRECTORY` from the renderer directory to rebuild
the Endymion report. For the full CPU pixel check run
`python corpus.py --workers 5 --batch 5`.

Optional report inputs corpus.jsonl and growth.jsonl are the complete CPU
corpus check and a separate run limited to programs whose prepared plans
contain a growth operation. The report verifies that those per-image metrics
match before showing their counts.
