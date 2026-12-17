#pragma once

namespace noise {
// Unsigned operations reproduce the low 32 bits of the tensor hash,
// including for negative lattice positions and overflowing products.
template <bool Perlin> __device__ D corner(unsigned i, unsigned j, unsigned seed, D x, D y) {
    unsigned h = i * 374761393u + j * 668265263u + seed;
    h = (h ^ (h >> 13)) * 1274126177u;
    h ^= h >> 16;
    if (!Perlin)
        return D(h) * (1. / 4294967295.);
    int g = int(h >> 29);
    int sign = 1 - 2 * (g & 1);
    if (g < 4)
        return (g < 2 ? x : y) * sign;
    return (x * sign + y * (1 - (g & 2))) * 0.7071067811865475244;
}

template <bool Perlin> __device__ D fade(D t) {
    return Perlin ? t * t * t * (t * (t * 6 - 15) + 10) : t * t * (3 - 2 * t);
}

template <bool Perlin>
__device__ D fractal(D x, D y, unsigned seed, int octaves, D lac, D persistence) {
    D total = 0, weight = .5;
    for (int k = 0; k < octaves; ++k) {
        D ix = floor(x), iy = floor(y), u = x - ix, v = y - iy;
        unsigned i = unsigned(__double2ll_rd(ix)), j = unsigned(__double2ll_rd(iy));
        unsigned h = seed + k * 37;
        D p = fade<Perlin>(u), q = fade<Perlin>(v);
        D top =
            corner<Perlin>(i, j, h, u, v) * (1 - p) + corner<Perlin>(i + 1, j, h, u - 1, v) * p;
        D bottom = corner<Perlin>(i, j + 1, h, u, v - 1) * (1 - p) +
                   corner<Perlin>(i + 1, j + 1, h, u - 1, v - 1) * p;
        D z = top * (1 - q) + bottom * q;
        total += weight * (Perlin ? .5 + .5 * z : z);
        x = x * lac + 5.2;
        y = y * lac + 1.7;
        weight *= persistence;
    }
    return total;
}

// Direct scalar fields and coordinate warps supply arbitrary coordinates.
__global__ void field(D *x, D *y, D *out, int count, unsigned seed, int octaves, int perlin,
                      D lac, D persistence) {
    int k = blockIdx.x * threads + threadIdx.x;
    if (k >= count)
        return;
    out[k] = perlin ? fractal<true>(x[k], y[k], seed, octaves, lac, persistence)
                    : fractal<false>(x[k], y[k], seed, octaves, lac, persistence);
}
extern "C" int noise_field(cudaStream_t stream, D **z, int count, unsigned seed, int octaves,
                           int perlin, D lac, D persistence) {
    field<<<(count + threads - 1) / threads, threads, 0, stream>>>(
        z[0], z[1], z[2], count, seed, octaves, perlin, lac, persistence);
    return cudaGetLastError();
}

// A DAG dispatch shares resolution, basis and octave count. All other
// controls, including the host-computed seeded rotation, vary per lane.
__global__ void sources(D *params, D *out, int count, int n, int octaves, int perlin,
                        int ridged) {
    int k = blockIdx.x * threads + threadIdx.x;
    if (k >= count)
        return;
    const D *p = params + 6 * (k / (n * n));
    D x = D(k % n) * (1. / n) - .5, y = D(k / n % n) * (1. / n) - .5;
    D u = (x * p[3] - y * p[4]) * p[5] + 20, v = (x * p[4] + y * p[3]) * p[5] + 20;
    D z = perlin ? fractal<true>(u, v, unsigned(p[0]), octaves, p[1], p[2])
                 : fractal<false>(u, v, unsigned(p[0]), octaves, p[1], p[2]);
    out[k] = ridged ? 1 - fabs(2 * z - 1) : z;
}
extern "C" int noise_sources(cudaStream_t stream, D **z, int count, int n, int octaves,
                             int perlin, int ridged) {
    sources<<<(count + threads - 1) / threads, threads, 0, stream>>>(z[0], z[1], count, n,
                                                                     octaves, perlin, ridged);
    return cudaGetLastError();
}

__device__ D draw(unsigned &state) {
    state += 0x6D2B79F5u;
    unsigned t = (state ^ (state >> 15)) * (1u | state);
    t ^= t + ((t ^ (t >> 7)) * (61u | t));
    return (t ^ (t >> 14)) * (1. / 4294967296.);
}
struct Gabor {
    unsigned seed;
    D frequency, orientation, flow, guide, falloff, carrier;
};
__global__ void gabor(D *x, D *y, D *guide, D *u, D *v, D *out, int count, Gabor p) {
    int k = blockIdx.x * threads + threadIdx.x;
    if (k >= count)
        return;
    D px = x[k] * N, py = y[k] * N;
    D angle = p.orientation + atan2(sample(v, px, py), sample(u, px, py)) * p.flow;
    angle += sample(guide, px, py) * p.guide;
    D c = cos(angle), s = sin(angle), xx = x[k] * p.frequency, yy = y[k] * p.frequency;
    long long i = __double2ll_rd(xx), j = __double2ll_rd(yy);
    D sum = 0;
    for (int dy = -1; dy <= 1; dy++)
        for (int dx = -1; dx <= 1; dx++) {
            unsigned seed =
                p.seed ^ (unsigned(i + dx) * 73856093u) ^ (unsigned(j + dy) * 19349663u);
            D a = xx - (D(i + dx) + draw(seed));
            D b = yy - (D(j + dy) + draw(seed));
            D phase = draw(seed) * 6.283185307179586;
            sum += exp(-(a * a + b * b) * p.falloff) * cos((a * c + b * s) * p.carrier + phase);
        }
    out[k] = .5 + sum * .25;
}
extern "C" int noise_gabor(cudaStream_t stream, D **z, int count, unsigned seed, D frequency,
                           D orientation, D flow, D guide, D falloff, D carrier) {
    Gabor p{seed, frequency, orientation, flow, guide, falloff, carrier};
    gabor<<<(count + threads - 1) / threads, threads, 0, stream>>>(z[0], z[1], z[2], z[3], z[4],
                                                                   z[5], count, p);
    return cudaGetLastError();
}
} // namespace noise
