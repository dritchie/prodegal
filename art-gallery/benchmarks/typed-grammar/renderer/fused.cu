// Build with --fmad=false. Each round32 corresponds to an explicit f() store.
#include <cuda_runtime.h>
#include <utility>

constexpr int N = 96, area = N * N, threads = 256;
using D = double;
__device__ D round32(D x) { return static_cast<float>(x); }

struct Cell {
    int i, x, y, r, l, b, t;
    __device__ Cell() {
        i = blockIdx.x * threads + threadIdx.x;
        x = i % N;
        y = i / N % N;
        r = i + (x == N - 1 ? 1 - N : 1);
        l = i + (x == 0 ? N - 1 : -1);
        b = i + (y == N - 1 ? N - area : N);
        t = i + (y == 0 ? area - N : -N);
    }
    __device__ D sum(const D *a) const { return a[r] + a[l] + a[b] + a[t]; }
    __device__ D lap(const D *a) const {
        int down = b - i, up = t - i;
        return .2 * sum(a) + .05 * ((a[r + down] + a[l + down]) + (a[r + up] + a[l + up])) - a[i];
    }
};

__device__ D sample(const D *a, D x, D y, int n = N, int stride = 1) {
    x = fmod(fmod(x, D(n)) + n, D(n));
    y = fmod(fmod(y, D(n)) + n, D(n));
    if (!isfinite(x) || !isfinite(y))
        return NAN;
    int i = int(x), j = int(y), r = (i + 1) % n, b = (j + 1) % n;
    D dx = x - i, dy = y - j;
    return (a[(j * n + i) * stride] * (1 - dx) + a[(j * n + r) * stride] * dx) * (1 - dy) +
           (a[(b * n + i) * stride] * (1 - dx) + a[(b * n + r) * stride] * dx) * dy;
}

// All solver launches cover whole 96x96 planes. Controls have one value per plane.
static_assert(area % threads == 0);
struct Pair {
    D *u, *v;
};
struct Triple {
    D *u, *v, *z;
};

__global__ void react(Pair a, Pair out, D *rate, D *da, D *db, D *kill) {
    Cell c;
    int i = c.i, k = i / area;
    D u = a.u[i], v = a.v[i], uvv = u * v * v;
    out.u[i] = round32(min(1., max(0., u + da[k] * c.lap(a.u) - uvv + rate[i] * (1 - u))));
    out.v[i] = round32(min(1., max(0., v + db[k] * c.lap(a.v) + uvv - (rate[i] + kill[k]) * v)));
}

struct Deposit {
    D *absorb, *x, *y, *water, *pigment, *edge, *low, *high;
};
__device__ D average(D *a, D x, D y) {
    return (sample(a, x - 1, y) + sample(a, x + 1, y) + sample(a, x, y - 1) + sample(a, x, y + 1)) /
           4;
}
__global__ void deposit(Triple a, Triple out, Deposit p) {
    int i = blockIdx.x * threads + threadIdx.x, k = i / area;
    D *wet = a.u + k * area, *pig = a.v + k * area;
    D x = p.x[i], y = p.y[i], w = average(wet, x, y), m = average(pig, x, y);
    D d = min(p.high[k], max(p.low[k], p.absorb[i] + fabs(a.u[i] - w) * p.edge[k]));
    D mobile = sample(pig, x, y) * (1 - p.pigment[k]) + m * p.pigment[k];
    out.u[i] = round32(
        max(0., (sample(wet, x, y) * (1 - p.water[k]) + w * p.water[k]) * (1 - p.absorb[i])));
    out.v[i] = round32(mobile * (1 - d));
    out.z[i] = round32(a.z[i] + mobile * d);
}

__global__ void divergence(Pair a, D *p, D *d) {
    Cell c;
    int i = c.i;
    d[i] = round32(a.u[c.r] - a.u[i] + a.v[c.b] - a.v[i]);
    p[i] = 0;
}
// Same-color cells never share an edge. A launch boundary synchronizes colors.
__global__ void pressure(D *p, D *d, int color) {
    Cell c;
    if (((c.x + c.y) & 1) == color)
        p[c.i] = round32((c.sum(p) - d[c.i]) * .25);
}
__global__ void gradient(Pair a, Pair out, D *p) {
    Cell c;
    int i = c.i;
    out.u[i] = round32(a.u[i] - (p[i] - p[c.l]));
    out.v[i] = round32(a.v[i] - (p[i] - p[c.t]));
}
__global__ void advect(Pair a, Pair out, D *dt) {
    Cell c;
    int i = c.i, k = i / area;
    D x = c.x, y = c.y, h = dt[k], *u = a.u + k * area, *v = a.v + k * area;
    out.u[i] = round32(sample(u, x - h * a.u[i], y - h * sample(v, x - .5, y + .5)));
    out.v[i] = round32(sample(v, x - h * sample(u, x + .5, y - .5), y - h * a.v[i]));
}
__global__ void diffuse(Pair base, Pair a, Pair out, D *viscosity) {
    Cell c;
    int i = c.i;
    D h = viscosity[i / area];
    out.u[i] = round32((base.u[i] + h * c.sum(a.u)) / (1 + 4 * h));
    out.v[i] = round32((base.v[i] + h * c.sum(a.v)) / (1 + 4 * h));
}
__global__ void dye(Pair a, D *src, D *dst, D *dt) {
    Cell c;
    int k = c.i / area;
    D x = c.x, y = c.y, h = dt[k];
    dst[c.i] = round32(sample(src + k * area, x - h * sample(a.u + k * area, x + .5, y),
                              y - h * sample(a.v + k * area, x, y + .5)));
}

static void project(cudaStream_t stream, int blocks, Pair a, Pair out, D *p, D *d, int steps) {
    divergence<<<blocks, threads, 0, stream>>>(a, p, d);
    for (int j = 0; j < steps; j++)
        for (int color = 0; color < 2; color++)
            pressure<<<blocks, threads, 0, stream>>>(p, d, color);
    gradient<<<blocks, threads, 0, stream>>>(a, out, p);
}

// PyTorch owns buffers, stream and device. Inputs are never overwritten.
// x is the ordered list of tensors supplied by fused.py.
extern "C" int solve(cudaStream_t stream, int op, int batch, int steps, D **x) {
    int blocks = batch * (area / threads);
    Pair a{x[0], x[1]};
    if (op == 0) {
        project(stream, blocks, a, {x[2], x[3]}, x[4], x[5], steps);
    } else if (op == 1) {
        Pair out{x[6], x[7]}, tmp{x[8], x[9]};
        for (int j = steps; j > 0; j--) {
            Pair dst = (j & 1) ? out : tmp;
            react<<<blocks, threads, 0, stream>>>(a, dst, x[2], x[3], x[4], x[5]);
            a = dst;
        }
    } else if (op == 2) {
        Triple state{x[0], x[1], x[5]}, out{x[11], x[12], x[13]}, tmp{x[14], x[15], x[16]};
        Deposit params{x[2], x[3], x[4], x[6], x[7], x[8], x[9], x[10]};
        for (int j = steps; j > 0; j--) {
            Triple dst = (j & 1) ? out : tmp;
            deposit<<<blocks, threads, 0, stream>>>(state, dst, params);
            state = dst;
        }
    } else {
        Pair base{x[8], x[9]}, odd{x[10], x[11]}, even{x[12], x[13]}, out{x[5], x[6]};
        D *src = x[2];
        for (int j = steps; j > 0; j--) {
            advect<<<blocks, threads, 0, stream>>>(a, base, x[3]);
            Pair prev = base;
            for (int i = 0; i < 6; i++) {
                Pair dst = i % 2 ? even : odd;
                diffuse<<<blocks, threads, 0, stream>>>(base, prev, dst, x[4]);
                prev = dst;
            }
            project(stream, blocks, prev, out, odd.u, odd.v, 35);
            a = out;
            D *dst = (j & 1) ? x[7] : x[14];
            dye<<<blocks, threads, 0, stream>>>(a, src, dst, x[3]);
            src = dst;
        }
    }
    return cudaGetLastError();
}

__global__ void paths(D *x0, D *y0, D *field, D *u, D *v, D *out, int count, int steps, int n,
                      int nf, int nv, D speed, D influence) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= count)
        return;
    D x = x0[i] * n, y = y0[i] * n, start = sample(field, x / n * nf, y / n * nf, nf);
    bool live = true;
    for (int j = 0; j < steps; j++) {
        D vx = sample(u, x / n * nv, y / n * nv, nv), vy = sample(v, x / n * nv, y / n * nv, nv);
        if (influence) {
            D angle = sample(field, x / n * nf, y / n * nf, nf) * 6.283;
            vx += cos(angle) * influence;
            vy += sin(angle) * influence;
        }
        D xx = x + vx * speed, yy = y + vy * speed;
        D *row = out + (size_t(i) * steps + j) * 6;
        row[0] = x;
        row[1] = y;
        row[2] = xx - x;
        row[3] = yy - y;
        row[4] = start;
        row[5] = live;
        live = live && xx >= 0 && xx < n && yy >= 0 && yy < n;
        x = live ? xx : 0;
        y = live ? yy : 0;
    }
}
extern "C" int strokes(cudaStream_t stream, D **x, int count, int steps, int n, int nf, int nv,
                       D speed, D influence) {
    paths<<<(count + threads - 1) / threads, threads, 0, stream>>>(
        x[0], x[1], x[2], x[3], x[4], x[5], count, steps, n, nf, nv, speed, influence);
    return cudaGetLastError();
}

// Stable sort groups all marks per pixel. Only the first thread in each
// group writes, preserving the float store after every overlapping mark.
__global__ void composite(const long long *pixels, const long long *ids, const D *alpha, const D *z,
                          D *value, D *coverage, int count) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= count || (i && pixels[i - 1] == pixels[i]))
        return;
    auto pixel = pixels[i];
    D w = coverage[pixel];
    do {
        w = round32(min(1., w + alpha[i]));
        ++i;
    } while (i < count && pixels[i] == pixel);
    value[pixel] = z[ids[i - 1]];
    coverage[pixel] = w;
}
extern "C" int paint_sorted(cudaStream_t stream, int count, const long long *pixels,
                            const long long *ids, D *alpha, D *z, D *value, D *coverage) {
    composite<<<(count + threads - 1) / threads, threads, 0, stream>>>(pixels, ids, alpha, z, value,
                                                                       coverage, count);
    return cudaGetLastError();
}

#include "deformation.cuh"

#include "fields.cuh"
#include "noise.cuh"
