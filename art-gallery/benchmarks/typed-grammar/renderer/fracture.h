#pragma once
#include <array>

// Shared Line, Field and Random definitions live in growth.cpp.
namespace cracks {
struct Tip {
    double x, y, angle;
    bool live = true;
};

static std::vector<Line> trace(const py::dict &s, uint32_t seed, const py::object &driver) {
    Field guide(driver);
    Random rand{seed};
    auto number = [&](const char *key) { return s[key].cast<double>(); };
    auto integer = [&](const char *key) { return s[key].cast<int>(); };
    double x0 = number("startMinX"), dx = number("startMaxX") - x0, y0 = number("startMinY"),
           dy = number("startMaxY") - y0, a0 = number("initialAngleMin"),
           da = number("initialAngleMax") - a0, b0 = number("branchAngleMin"),
           db = number("branchAngleMax") - b0, e = number("gradientStep"),
           turn = number("turnRange"), influence = number("guideInfluence"),
           length = number("stepLength"), width = number("crackWidth"),
           prob = number("branchProbability");
    int steps = integer("iterations"), cap = integer("maxTips"),
        count = std::min(cap, integer("initialCracks"));
    py::gil_scoped_release release;
    std::vector<Tip> tips;
    std::vector<Line> lines;
    std::array<int, 128 * 128> owner;
    owner.fill(-1);
    for (int i = 0; i < count; ++i)
        tips.push_back({x0 + rand() * dx, y0 + rand() * dy, a0 + rand() * da});
    for (int step = 0; step < steps; ++step) {
        // New tips start next step. Retired indices still count toward the cap.
        int size = tips.size();
        for (int i = 0; i < size; ++i) {
            auto [x, y, a, live] = tips[i];
            if (!live)
                continue;
            double gx = guide.sample<true>(x + e, y) - guide.sample<true>(x - e, y);
            double gy = guide.sample<true>(x, y + e) - guide.sample<true>(x, y - e);
            a += (rand() - .5) * turn + (gx * std::cos(a) + gy * std::sin(a)) * influence;
            double u = x + std::cos(a) * length, v = y + std::sin(a) * length;
            if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) {
                tips[i].live = false;
                continue;
            }
            int &id = owner[int(v * 128) * 128 + int(u * 128)];
            if (id != -1 && id != i) {
                tips[i].live = false;
                continue;
            }
            id = i;
            lines.emplace_back(Point{x, y}, Point{u, v}, double(step) / steps, i, width);
            tips[i] = {u, v, a};
            if (int(tips.size()) < cap && rand() < prob) {
                double sign = rand() < .5 ? -1 : 1;
                tips.push_back({u, v, a + sign * (b0 + rand() * db)});
            }
        }
    }
    return lines;
}

constexpr int M = 192;
static py::array_t<double>
regions(const std::vector<Line> &lines,
        py::array_t<bool, py::array::c_style | py::array::forcecast> blocked, int n) {
    if (blocked.size() != M * M || n <= 0)
        throw py::value_error("invalid region grid");
    auto mask = blocked.data();
    py::array_t<double> image({n, n});
    auto out = image.mutable_data();
    py::gil_scoped_release release;
    std::vector<float> labels(M * M), coverage(size_t(n) * n);
    std::vector<int> queue;
    queue.reserve(M * M);
    auto fill = [&](bool cross) {
        for (size_t i = 0; i < queue.size(); ++i) {
            int k = queue[i];
            auto visit = [&](int j) {
                if (!labels[j] && (cross || !mask[j])) {
                    labels[j] = labels[k];
                    queue.push_back(j);
                }
            };
            if (k % M)
                visit(k - 1);
            if (k % M < M - 1)
                visit(k + 1);
            if (k >= M)
                visit(k - M);
            if (k < M * (M - 1))
                visit(k + M);
        }
        queue.clear();
    };
    int idx = 0;
    for (int i = 0; i < M * M; ++i)
        if (!labels[i] && !mask[i]) {
            labels[i] = std::fmod(++idx * .61803398875, 1.);
            queue.push_back(i);
            fill(false);
        }
    // Ties across the crack follow scanline seed order and L,R,U,D traversal.
    for (int i = 0; i < M * M; ++i)
        if (labels[i])
            queue.push_back(i);
    fill(true);
    double scale = double(n) / M;
    for (auto &[p, q, age, region, width] : lines) {
        double x = p.first * n, y = p.second * n, u = q.first * n, v = q.second * n, dx = u - x,
               dy = v - y, d = dx * dx + dy * dy, r = (std::max(1. / M, width) + .35 / M) * n,
               reach = r + .5 * scale;
        int loX = std::clamp(std::ceil(std::min(x, u) - reach), 0., double(n));
        int loY = std::clamp(std::ceil(std::min(y, v) - reach), 0., double(n));
        for (int j = loY; j < n && j <= std::max(y, v) + reach; ++j)
            for (int i = loX; i < n && i <= std::max(x, u) + reach; ++i) {
                double t = d ? std::clamp(((i - x) * dx + (j - y) * dy) / d, 0., 1.) : 0;
                double w = std::clamp(
                    (r - distance(i - x - t * dx, j - y - t * dy)) / scale + .5, 0., 1.);
                auto &z = coverage[size_t(j) * n + i];
                z = std::max(z, float(w * w * (3 - 2 * w)));
            }
    }
    auto index = [&](int i) { return std::min(M - 1, int(double(i) / n * M + .5)); };
    for (int y = 0; y < n; ++y)
        for (int x = 0; x < n; ++x) {
            size_t i = size_t(y) * n + x;
            out[i] = float(labels[index(y) * M + index(x)] * (1. - coverage[i]));
        }
    return image;
}
} // namespace cracks
