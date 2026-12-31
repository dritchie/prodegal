// Included by growth.cpp to share the seeded generator and field storage.
#pragma once
#include <array>

namespace particles {
constexpr double tau = 6.283185307179586;
using Transform = std::tuple<double, double, double, double, double, int>;

static py::array_t<float> flame(const std::vector<Transform> &table, uint32_t seed,
                                const py::object &guide, int n, int samples, int burn,
                                double scale, double base) {
    if (table.empty() || n <= 0 || scale == 0)
        throw py::value_error("invalid flame parameters");
    Field field(guide);
    py::array_t<float> result({n, n});
    auto out = result.mutable_data();
    py::gil_scoped_release release;
    Random random{seed};
    std::vector<size_t> visits(size_t(n) * n);
    double x = 0, y = 0;
    // A single orbit consumes every draw, including those outside the image.
    for (int64_t i = 0; i < int64_t(n) * n * samples + burn; ++i) {
        auto [c, t, k, dx, dy, mode] = table[size_t(random() * table.size())];
        double u = k * (x * c - y * t) + dx, v = k * (x * t + y * c) + dy,
               d = u * u + v * v + .1;
        switch (mode) {
        case 0:
            x = u;
            y = v;
            break;
        case 1:
            x = std::sin(u * 2);
            y = std::sin(v * 2);
            break;
        case 2: {
            double a = std::sin(d), b = std::cos(d);
            x = u * a - v * b;
            y = u * b + v * a;
            break;
        }
        default:
            x = u / d * .6;
            y = v / d * .6;
        }
        if (i <= burn)
            continue;
        double j = (x / scale + .5) * n, h = (y / scale + .5) * n;
        if (j >= 0 && j < n && h >= 0 && h < n)
            ++visits[size_t(h) * n + size_t(j)];
    }
    for (size_t i = 0; i < visits.size(); ++i) {
        float val = 0;
        if (visits[i]) {
            double inc = std::max(0.0, base + field.sample<true>(double(i % n) / n, double(i / n) / n));
            for (size_t j = 0; j < visits[i]; ++j)
                val = float(val + inc);
        }
        out[i] = std::log1p(double(val));
    }
    return result;
}

constexpr int N = 96;
struct Agent {
    double x, y, t;
};
static double wrap(double x, double period) {
    double z = std::fmod(x, period);
    return z < 0 ? z + period : z;
}

static py::array_t<float> trail(const py::dict &s, uint32_t seed, const py::object &guide,
                                const py::object &vx, const py::object &vy) {
    Field field(guide), u(vx), v(vy);
    int count = s["agentCount"].cast<int>(), steps = s["iterations"].cast<int>();
    auto param = [&](const char *name) { return s[name].cast<double>(); };
    double distance = param("sensorDistance"), angle = param("sensorAngle"),
           influence = param("guideInfluence"), turn = param("turnAngle"),
           jitter = param("randomTurning"), speed = param("speed"),
           flow = param("flowInfluence"), deposit = param("depositAmount"),
           d = param("trailDiffusion"), retention = param("trailRetention");
    py::array_t<float> result({N, N});
    float *a = result.mutable_data();
    py::gil_scoped_release release;
    std::fill_n(a, N * N, 0.f);
    std::array<float, N * N> scratch;
    float *next = scratch.data();
    Random random{seed};
    std::vector<Agent> agents;
    for (int i = 0; i < count; ++i)
        agents.push_back({random() * N, random() * N, random() * tau});
    auto sense = [&](double x, double y, double t) {
        x += std::cos(t) * distance;
        y += std::sin(t) * distance;
        if (!std::isfinite(x) || !std::isfinite(y))
            throw std::domain_error("invalid sensor position");
        int i = int(wrap(std::floor(x), N)), j = int(wrap(std::floor(y), N));
        int p = (i + 1) % N, q = (j + 1) % N;
        double dx = wrap(x, 1), dy = wrap(y, 1);
        return (a[j * N + i] * (1 - dx) + a[j * N + p] * dx) * (1 - dy) +
               (a[q * N + i] * (1 - dx) + a[q * N + p] * dx) * dy +
               field.sample<true>(x / N, y / N) * influence;
    };
    for (int step = 0; step < steps; ++step) {
        // Later agents sense earlier deposits and share conditional random draws.
        for (auto &[x, y, t] : agents) {
            double left = sense(x, y, t - angle), center = sense(x, y, t),
                   right = sense(x, y, t + angle);
            t += center >= std::max(left, right) ? (random() - .5) * jitter
                                                 : (left > right ? -turn : turn);
            double dx = u.sample<true>(x / N, y / N), dy = v.sample<true>(x / N, y / N);
            x = wrap(x + std::cos(t) * speed + dx * flow + N, N);
            y = wrap(y + std::sin(t) * speed + dy * flow + N, N);
            if (!(x >= 0 && x < N && y >= 0 && y < N))
                throw std::domain_error("invalid agent position");
            a[int(y) * N + int(x)] += deposit;
        }
        // Separate destination allows vectorization across independent cells.
        for (int j = 0; j < N; ++j) {
            auto row = a + j * N, up = a + ((j + N - 1) % N) * N, down = a + ((j + 1) % N) * N;
            for (int i = 0; i < N; ++i) {
                double adjacent =
                    double(row[(i + N - 1) % N]) + row[(i + 1) % N] + up[i] + down[i];
                next[j * N + i] = (row[i] * (1 - d) + adjacent * d / 4) * retention;
            }
        }
        std::swap(a, next);
    }
    if (a == scratch.data())
        std::copy_n(a, N * N, next);
    return result;
}
} // namespace particles
