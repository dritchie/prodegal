// Mipmap construction follows Float32Array stores, including each weighted add.
#pragma once
namespace deformation {
struct Pyramid {
    D *data[32];
    int size[32];
    int levels, channels, boundary;
    bool zero_invalid;
};
__device__ D weight(int output, int input, int m, int n) {
    D start = D(output) * m / n;
    return max(0., min(start + D(m) / n, D(input + 1)) - max(start, D(input))) * n / m;
}
__global__ void reduce(const D *src, D *dst, int m, int n, int channels) {
    int k = blockIdx.x * threads + threadIdx.x;
    if (k >= n * n * channels)
        return;
    int x = k / channels % n, y = k / channels / n, c = k % channels;
    D sum = 0;
    if (m % 2 == 0) {
        for (int j = 0; j < 2; j++)
            for (int i = 0; i < 2; i++)
                sum = round32(sum + src[((2 * y + j) * m + 2 * x + i) * channels + c] * .25);
    } else {
        for (int j = 0; j < 3; j++)
            for (int i = 0; i < 3; i++) {
                int u = min(m - 1, x * m / n + i), v = min(m - 1, y * m / n + j);
                D w = weight(y, v, m, n) * weight(x, u, m, n);
                sum = round32(sum + src[(v * m + u) * channels + c] * w);
            }
    }
    dst[k] = sum;
}

enum Boundary { Repeat, Mirror, Clamp, Transparent };
__device__ int coord(int i, int n, int mode) {
    if (mode == Repeat)
        return i % n;
    if (mode == Mirror) {
        i = (i % (2 * n) + 2 * n) % (2 * n);
        return min(i, 2 * n - 1 - i);
    }
    return max(0, min(n - 1, i));
}
__device__ D at(const Pyramid &p, int level, int x, int y, int c) {
    int n = p.size[level];
    if (p.boundary == Transparent && (x < 0 || y < 0 || x >= n || y >= n))
        return 0.;
    return p
        .data[level][(coord(y, n, p.boundary) * n + coord(x, n, p.boundary)) * p.channels + c];
}
__device__ D bilinear(const Pyramid &p, int level, D u, D v, int c) {
    int n = p.size[level];
    D x = (u + .5) * n - .5, y = (v + .5) * n - .5;
    if (p.boundary == Repeat) {
        x = fmod(fmod(x, D(n)) + n, D(n));
        y = fmod(fmod(y, D(n)) + n, D(n));
    }
    // Singular maps may have finite coordinates far outside a 32-bit grid.
    D ix = floor(x), iy = floor(y);
    D dx = x - ix, dy = y - iy;
    if (p.boundary == Mirror) {
        ix = fmod(ix, D(2 * n));
        iy = fmod(iy, D(2 * n));
    }
    int i = int(max(-2., min(ix, D(n * 2)))), j = int(max(-2., min(iy, D(n * 2))));
    if (p.boundary == Mirror) {
        i = int(ix);
        j = int(iy);
    }

    return (at(p, level, i, j, c) * (1 - dx) + at(p, level, i + 1, j, c) * dx) * (1 - dy) +
           (at(p, level, i, j + 1, c) * (1 - dx) + at(p, level, i + 1, j + 1, c) * dx) * dy;
}
__global__ void trilinear(Pyramid p, D *x, D *y, D *lod, D *result) {
    int k = blockIdx.x * threads + threadIdx.x;
    int i = k / p.channels, c = k % p.channels;
    if (i >= p.size[0] * p.size[0])
        return;
    if (!isfinite(x[i]) || !isfinite(y[i])) {
        result[k] = p.zero_invalid ? 0. : round32(p.data[p.levels][c]);
        return;
    }
    int level = lod ? int(lod[i]) : 0;
    D z = bilinear(p, level, x[i], y[i], c);
    if (level < p.levels) {
        D t = lod[i] - level;
        z = z * (1 - t) + bilinear(p, level + 1, x[i], y[i], c) * t;
    }
    result[k] = round32(z);
}

extern "C" int mipmap(cudaStream_t stream, D **buffers, int n, int channels, int boundary) {
    Pyramid p{};
    // Negative selects a single level. Bit 2 marks an invalid hyperbolic sample.
    bool direct = boundary < 0;
    p.boundary = direct ? Clamp : boundary & 3;
    p.zero_invalid = !direct && (p.boundary == Transparent || (boundary & 4));
    p.channels = channels;
    p.data[0] = buffers[0];
    p.size[0] = n;
    for (int m = n; !direct && m > 1; m /= 2) {
        int k = ++p.levels;
        p.data[k] = buffers[4 + k];
        p.size[k] = m / 2;
        int count = (m / 2) * (m / 2) * channels;
        reduce<<<(count + threads - 1) / threads, threads, 0, stream>>>(
            p.data[k - 1], p.data[k], m, m / 2, channels);
    }
    trilinear<<<(n * n * channels + threads - 1) / threads, threads, 0, stream>>>(
        p, buffers[1], buffers[2], direct ? nullptr : buffers[3], buffers[4]);
    return cudaGetLastError();
}

__device__ D driver(D *a, int n, D x, D y) { return sample(a, (x + .5) * n, (y + .5) * n, n); }
__global__ void integrate(D *xs, D *ys, D *a, D *b, D *u, D *v, int count, int n, int steps,
                          D dt, bool curl) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= count)
        return;
    D x = xs[i], y = ys[i];
    for (int j = 0; j < steps; j++) {
        if (curl) {
            D dx = (driver(a, n, x + .008, y) - driver(a, n, x - .008, y)) / .016;
            D dy = (driver(a, n, x, y + .008) - driver(a, n, x, y - .008)) / .016;
            D k = dt / max(1., hypot(dx, dy));
            x += k * dy;
            y -= k * dx;
        } else {
            D p = (x + .5) * 96, q = (y + .5) * 96;
            D dx = sample(a, p + .5, q) / 96, dy = sample(b, p, q + .5) / 96;
            p = (x - dt * dx * .5 + .5) * 96;
            q = (y - dt * dy * .5 + .5) * 96;
            x -= dt * (sample(a, p + .5, q) / 96);
            y -= dt * (sample(b, p, q + .5) / 96);
        }
    }
    u[i] = x;
    v[i] = y;
}
extern "C" int warp_steps(cudaStream_t stream, D **z, int count, int n, int steps, D dt,
                          int curl) {
    integrate<<<(count + threads - 1) / threads, threads, 0, stream>>>(
        z[0], z[1], z[2], z[3], z[4], z[5], count, n, steps, dt, curl);
    return cudaGetLastError();
}
} // namespace deformation

// Apply the inverse Jacobian after mirror and seam handling.
__global__ void pullback(D *a, D *b, D *c, D *d, D *vx, D *vy, D *x, D *y, D *u, D *v,
                         int count, bool transparent) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= count)
        return;
    D det = a[i] * d[i] - b[i] * c[i];
    if (!isfinite(det) || fabs(det) < 1e-10 ||
        (transparent && !(fabs(x[i]) <= .5 && fabs(y[i]) <= .5))) {
        u[i] = v[i] = 0;
        return;
    }
    D p = (d[i] / det) * vx[i] - (b[i] / det) * vy[i];
    D q = (a[i] / det) * vy[i] - (c[i] / det) * vx[i];
    u[i] = round32(p > 1e4 ? 1e4 : p < -1e4 ? -1e4 : p);
    v[i] = round32(q > 1e4 ? 1e4 : q < -1e4 ? -1e4 : q);
}
extern "C" int inverse_velocity(cudaStream_t stream, D **z, int count, int transparent) {
    pullback<<<(count + threads - 1) / threads, threads, 0, stream>>>(
        z[0], z[1], z[2], z[3], z[4], z[5], z[6], z[7], z[8], z[9], count, transparent);
    return cudaGetLastError();
}

// One thread follows one orbit until it reaches the fundamental triangle.
// The autograd path for computing the velocity Jacobian stays in PyTorch.
__global__ void fold_triangle(D *x, D *y, D *out_x, D *out_y, int count, D a, D d, D rr, D w,
                              D h) {
    int i = blockIdx.x * threads + threadIdx.x;
    if (i >= count)
        return;
    D u = x[i], v = y[i];
    for (int j = 0; j < 80; ++j) {
        D theta = fmod(atan2(v, u), 2 * a);
        if (theta < 0)
            theta += 2 * a;
        D angle = min(theta, 2 * a - theta);
        if (angle < 1e-6)
            angle = 0;
        else if (fabs(angle - a) < 1e-6)
            angle = a;
        D r = hypot(u, v);
        u = r * cos(angle);
        v = r * sin(angle);
        D dist = (u - d) * (u - d) + v * v;
        if (!(dist < rr - 1e-7)) {
            out_x[i] = u / w - .5;
            out_y[i] = v / h - .5;
            return;
        }
        D k = rr / dist;
        u = d + (u - d) * k;
        v *= k;
    }
    out_x[i] = out_y[i] = NAN;
}

extern "C" int triangle_map(cudaStream_t stream, D **z, int count, D a, D d, D rr, D w, D h) {
    fold_triangle<<<(count + threads - 1) / threads, threads, 0, stream>>>(
        z[0], z[1], z[2], z[3], count, a, d, rr, w, h);
    return cudaGetLastError();
}
