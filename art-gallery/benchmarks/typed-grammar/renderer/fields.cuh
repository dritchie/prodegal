#pragma once

namespace fields {
__global__ void advect(D *src, D *u, D *v, D *out, int n, int steps, D dt) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= n * n)
        return;
    // PyTorch CUDA divides tensors by host scalars via reciprocal multiplication.
    D x = D(i % n) * (1. / n) * N, y = D(i / n) * (1. / n) * N;
    for (int j = 0; j < steps; j++) {
        D dx = sample(u, x, y), dy = sample(v, x, y);
        x -= dx * dt;
        y -= dy * dt;
    }
    out[i] = sample(src, x * (1. / N) * n, y * (1. / N) * n, n);
}
extern "C" int advect_field(cudaStream_t stream, D **z, int n, int steps, D dt) {
    advect<<<(n * n + threads - 1) / threads, threads, 0, stream>>>(z[0], z[1], z[2], z[3], n,
                                                                    steps, dt);
    return cudaGetLastError();
}

// Use input coordinates in pixels. Repeat wrapping, including the extra
// addition of n, follows sample() even for subpixel steps near the edges.
__device__ D diff(D *z, D x, D y, D dx, D dy, int n) {
    return round32((sample(z, x + dx, y + dy, n) - sample(z, x - dx, y - dy, n)) * .5);
}
__global__ void gradients(D *a, D *dx, D *dy, int n) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= n * n)
        return;
    D x = i % n, y = i / n, h = D(n) / 420;
    dx[i] = diff(a, x, y, h, 0, n);
    dy[i] = diff(a, x, y, 0, h, n);
}
extern "C" int field_gradient(cudaStream_t stream, D **z, int n) {
    gradients<<<(n * n + threads - 1) / threads, threads, 0, stream>>>(z[0], z[1], z[2], n);
    return cudaGetLastError();
}

__global__ void bundle(D *rgb, D *height, D *coverage, D *color, D *out_h, D *out_c, int size,
                       int n) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= n * n)
        return;
    int x = i % n, y = i / n, count = (size + n - 1) / n;
    for (int c = 0; c < 3; c++) {
        D sum = 0;
        for (int u = 0; u < count; u++)
            for (int v = 0; v < count; v++) {
                D p = (x + (u + .5) / count) * (1. / n) * size,
                  q = (y + (v + .5) / count) * (1. / n) * size;
                sum += sample(rgb + c, p, q, size, 3);
            }
        color[3 * i + c] = round32(sum * (1. / (count * count)));
    }
    D p = D(x) * (1. / n) * size, q = D(y) * (1. / n) * size;
    out_h[i] = round32(sample(height, p, q, size));
    out_c[i] = round32(sample(coverage, p, q, size));
}
extern "C" int bundle_resize(cudaStream_t stream, D **z, int size, int n) {
    bundle<<<(n * n + threads - 1) / threads, threads, 0, stream>>>(z[0], z[1], z[2], z[3],
                                                                    z[4], z[5], size, n);
    return cudaGetLastError();
}
} // namespace fields
