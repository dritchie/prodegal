// Point-parallel differential growth. The order of every floating-point
// reduction, subdivision and RNG draw is part of the gallery's image format.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <pybind11/numpy.h>
#include <pybind11/stl.h>
#include <stdexcept>
#include <tuple>
#include <utility>
#include <vector>

#ifdef __APPLE__
#include <dispatch/dispatch.h>
#endif
#if defined(__AVX2__)
#include <immintrin.h>
#elif defined(__aarch64__)
#include <arm_neon.h>
#endif

namespace py = pybind11;
using Point = std::pair<double, double>;
using Path = std::pair<std::vector<Point>, bool>;
using Paths = std::vector<Path>;
using Line = std::tuple<Point, Point, double, int, double>;

struct Field {
    using Array = py::array_t<double, py::array::c_style | py::array::forcecast>;
    Array storage;
    const double *data = nullptr;
    int n = 0;
    double constant = 0;

    explicit Field(py::handle a) {
        if (!py::isinstance<py::array>(a)) {
            constant = a.cast<double>();
            return;
        }
        storage = Array::ensure(a);
        if (!storage || storage.ndim() != 2 || storage.shape(0) != storage.shape(1) ||
            !storage.size())
            throw py::value_error("expected square growth field");
        n = storage.shape(0);
        data = storage.data();
    }
    double operator()(double x, double y) const { return sample<false>(x,y); }
    template<bool pythonModulo>
    double sample(double x, double y) const {
        if (!data)
            return constant;
        // Keep both modulo operations, including the roundoff from adding n.
        auto wrap = [this](double z) {
            double r = std::fmod(z * n, n);
            if (pythonModulo && r < 0) r += n;
            return std::fmod(r + n, n);
        };
        x = wrap(x);
        y = wrap(y);
        if (pythonModulo && !(x >= 0 && y >= 0))
            throw std::domain_error("invalid particle sample");
        int i = int(x), j = int(y), p = (i + 1) % n, q = (j + 1) % n;
        double u = x - i, v = y - j;
        return (data[j * n + i] * (1 - u) + data[j * n + p] * u) * (1 - v) +
               (data[q * n + i] * (1 - u) + data[q * n + p] * u) * v;
    }
};

struct Random {
    uint32_t seed;
    double operator()() {
        seed += 0x6D2B79F5u;
        uint32_t t = (seed ^ (seed >> 15)) * (1u | seed);
        t ^= t + ((t ^ (t >> 7)) * (61u | t));
        return (t ^ (t >> 14)) / 4294967296.0;
    }
};

static inline double distance(double x, double y) {
    double m = std::max(std::abs(x), std::abs(y));
    if (!m)
        return 0;
    x /= m;
    y /= m;
    return m * std::sqrt(x * x + y * y);
}

struct Settings {
    double radius, spacing, rest, spring, repulsion, influence, flow, outward, jitter, width;
    int steps, interval, cap;
    bool history;
    explicit Settings(const py::dict &s)
        : radius(s["repulsionRadius"].cast<double>()),
          spacing(s["subdivisionSpacing"].cast<double>()),
          rest(s["neighborSpacing"].cast<double>()), spring(s["springStrength"].cast<double>()),
          repulsion(s["repulsionStrength"].cast<double>()),
          influence(s["guideInfluence"].cast<double>()), flow(s["flowInfluence"].cast<double>()),
          outward(s["outwardForce"].cast<double>()), jitter(s["subdivisionJitter"].cast<double>()),
          width(s["strokeWidth"].cast<double>()), steps(s["iterations"].cast<int>()),
          interval(s["historyInterval"].cast<int>()), cap(s["maxCurvePoints"].cast<int>()),
          history(s["retainHistory"].cast<bool>()) {
        if (!(radius >= 0.001) || interval < 1)
            throw py::value_error("invalid growth settings");
    }
};

struct Vertex {
    double x, y;
    int before, after, cell;
};

// Counting sort stores each neighborhood row contiguously. Seeded curves
// visit the nine buckets in row-major order. A ring visits ascending point
// IDs instead, so it scatters into all nine destination buckets up front.
struct Grid {
    int pitch;
    std::vector<int> offset, cursor, ids;
    std::vector<double> xs, ys;
    explicit Grid(double r) : pitch(int(1 / r) + 4), offset(pitch * pitch + 1) {}

    void build(const std::vector<Vertex> &points, bool ring) {
        std::fill(offset.begin(), offset.end(), 0);
        auto scatter = [&](int cell, auto fn) {
            if (!ring) {
                fn(cell);
                return;
            }
            for (int row = -pitch; row <= pitch; row += pitch)
                for (int k = -1; k <= 1; k++)
                    fn(cell + row + k);
        };
        for (auto &p : points)
            scatter(p.cell, [&](int c) { ++offset[c + 1]; });
        for (size_t i = 1; i < offset.size(); ++i)
            offset[i] += offset[i - 1];
        cursor = offset;
        xs.resize(offset.back());
        ys.resize(offset.back());
        ids.resize(offset.back());
        for (int i = 0; i < int(points.size()); ++i)
            scatter(points[i].cell, [&](int c) {
                int j = cursor[c]++;
                xs[j] = points[i].x;
                ys[j] = points[i].y;
                ids[j] = i;
            });
    }
};

#if defined(__AVX2__) || defined(__aarch64__)
// GCC/Clang native vectors use the host ISA selected by build_growth.py.
template <int N> struct Vector;
#ifdef __AVX512F__
template <> struct Vector<8> {
    using Type = __m512d;
};
#endif
#ifdef __AVX2__
template <> struct Vector<4> {
    using Type = __m256d;
};
#else
template <> struct Vector<2> {
    using Type = float64x2_t;
};
#endif
template <int N> struct Pack {
    using V = typename Vector<N>::Type;
    static V load(const double *a) {
        V v;
        std::memcpy(&v, a, sizeof(v));
        return v;
    }
    static V root(V z) {
#ifdef __AVX512F__
        if constexpr (N == 8)
            return _mm512_sqrt_pd(z);
#endif
#ifdef __AVX2__
        if constexpr (N == 4)
            return _mm256_sqrt_pd(z);
#else
        if constexpr (N == 2)
            return vsqrtq_f64(z);
#endif
    }
};
#endif

struct Update {
    const Settings &s;
    const Field &guide, &u, &v;
    const Grid &grid;
    const std::vector<Vertex> &points;
    std::vector<Point> &next;
    bool ring;
    int workers;

    template <int N> void push(int i, int j, int end, double &fx, double &fy) const {
        const auto &p = points[i];
#if defined(__AVX2__) || defined(__aarch64__)
        if constexpr (N > 1) {
            using P = Pack<N>;
            using V = typename P::V;
            for (; j + N <= end; j += N) {
                V x = p.x - P::load(grid.xs.data() + j), y = p.y - P::load(grid.ys.data() + j);
                V ax = (x < 0.0) ? -x : x, ay = (y < 0.0) ? -y : y;
                V m = (ax > ay) ? ax : ay;
                V scale = (m == 0.0) ? (V{} + 1.0) : m;
                V a = x / scale, b = y / scale;
                V d = m * P::root(a * a + b * b);
                V denom = (d == 0.0) ? (V{} + 1.0) : d;
                V dx = x / denom * (s.radius - d) * s.repulsion;
                V dy = y / denom * (s.radius - d) * s.repulsion;
                // Never use a horizontal sum. The reference accumulates
                // one neighbor at a time, including across bucket edges.
                for (int k = 0; k < N; ++k) {
                    int id = grid.ids[j + k];
                    if (id != p.before && id != p.after && d[k] > 0 && d[k] < s.radius) {
                        fx += dx[k];
                        fy += dy[k];
                    }
                }
            }
        }
#endif
        for (; j < end; ++j) {
            int id = grid.ids[j];
            if (id == i || id == p.before || id == p.after)
                continue;
            double x = p.x - grid.xs[j], y = p.y - grid.ys[j];
            if (std::abs(x) >= s.radius || std::abs(y) >= s.radius)
                continue;
            double d = distance(x, y);
            if (d > 0 && d < s.radius) {
                fx += x / d * (s.radius - d) * s.repulsion;
                fy += y / d * (s.radius - d) * s.repulsion;
            }
        }
    }

    template <int N> void point(int i) const {
        const auto &p = points[i];
        if (p.before < 0) {
            next[i] = {p.x, p.y};
            return;
        }
        double g = guide(p.x, p.y), rest = s.rest + g * s.influence, dx = 0, dy = 0;
        for (int j : {p.before, p.after}) {
            double x = p.x - points[j].x, y = p.y - points[j].y;
            double d = distance(x, y);
            if (!d)
                d = 1;
            dx += x / d * (rest - d) * s.spring;
            dy += y / d * (rest - d) * s.spring;
        }
        if (ring)
            push<N>(i, grid.offset[p.cell], grid.offset[p.cell + 1], dx, dy);
        else
            for (int row = -grid.pitch; row <= grid.pitch; row += grid.pitch)
                push<N>(i, grid.offset[p.cell + row - 1], grid.offset[p.cell + row + 2], dx, dy);
        auto move = [&](double x, double force, double vel) {
            double z = x + force + vel * s.flow + (ring ? (x - 0.5) * s.outward * g : 0);
            return std::max(ring ? 0.07 : 0., std::min(ring ? 0.93 : 1., z));
        };
        next[i] = {move(p.x, dx, u(p.x, p.y)), move(p.y, dy, v(p.x, p.y))};
    }

    template <int N> void advance() {
        int count = points.size();
        if (workers == 1 || count < 1024) {
            for (int i = 0; i < count; ++i)
                point<N>(i);
            return;
        }
#ifdef __APPLE__
        dispatch_apply_f(workers, dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), this,
                         [](void *ptr, size_t lane) {
                             auto &job = *static_cast<Update *>(ptr);
                             for (int i = job.points.size() * lane / job.workers;
                                  i < int(job.points.size() * (lane + 1) / job.workers); ++i)
                                 job.point<N>(i);
                         });
#else
#pragma omp parallel for schedule(dynamic, 64) num_threads(workers)
        for (int i = 0; i < count; ++i)
            point<N>(i);
#endif
    }
};

static std::vector<Line> simulate(Paths paths, bool ring, Random random, const Settings &s,
                                  const Field &guide, const Field &u, const Field &v, int threads,
                                  int lanes) {
    py::gil_scoped_release release;
    Grid grid(s.radius);
    std::vector<Vertex> points;
    std::vector<Point> next;
    std::vector<Line> history;
    for (int t = 0; t < s.steps; ++t) {
        points.clear();
        for (auto &[ps, closed] : paths) {
            if (points.size() + ps.size() > 12000)
                throw std::invalid_argument("growth exceeds contour budget");
            int start = points.size(), count = ps.size();
            for (int i = 0; i < count; ++i) {
                auto [x, y] = ps[i];
                if (!(x >= 0 && y >= 0 && x <= 1 && y <= 1))
                    throw std::invalid_argument("growth point outside unit square");
                int cell = int(x / s.radius) + 1 + grid.pitch * (int(y / s.radius) + 1);
                bool fixed = !closed && (i == 0 || i + 1 == count);
                points.push_back({x, y, fixed ? -1 : start + (i + count - 1) % count,
                                  start + (i + 1) % count, cell});
            }
        }
        grid.build(points, ring);
        next.resize(points.size());
        Update update{s, guide, u, v, grid, points, next, ring, threads};
        switch (lanes) {
#ifdef __AVX512F__
        case 8:
            update.advance<8>();
            break;
#endif
#ifdef __AVX2__
        case 4:
            update.advance<4>();
            break;
#elif defined(__aarch64__)
        case 2:
            update.advance<2>();
            break;
#endif
        case 1:
            update.advance<1>();
            break;
        default:
            throw std::invalid_argument("unsupported SIMD width");
        }
        // Topology changes and random draws are serial in curve order.
        int start = 0, available = 12000 - int(next.size());
        bool save = t + 1 == s.steps || (s.history && t % s.interval == 0);
        for (int c = 0; c < int(paths.size()); ++c) {
            auto &[ps, closed] = paths[c];
            int count = ps.size(), spare = s.cap - count - int(ring);
            ps.clear();
            for (int i = 0; i < count; ++i) {
                auto [x, y] = next[start + i];
                ps.emplace_back(x, y);
                if (spare <= 0 || !available || (!closed && i + 1 == count))
                    continue;
                auto [qx, qy] = next[start + (i + 1) % count];
                if (distance(x - qx, y - qy) > s.spacing) {
                    auto jitter = [&]() { return ring ? (random() - 0.5) * s.jitter : 0.; };
                    double a = (x + qx) / 2 + jitter();
                    double b = (y + qy) / 2 + jitter();
                    ps.emplace_back(a, b);
                    --available;
                    --spare;
                }
            }
            start += count;
            if (save) {
                for (int i = 0; i < int(ps.size()) - int(!closed); ++i)
                    history.emplace_back(ps[i], ps[(i + 1) % ps.size()], double(t) / s.steps,
                                         ring ? t / s.interval : c, s.width);
            }
        }
    }
    return history;
}

#include "particles.h"
#include "fracture.h"
#include "trees.h"
#include "contours.h"

PYBIND11_MODULE(_growth, m) {
    m.def("contours", &contours);
    m.def("tiles", &trees::tiles);
    m.def("branches", &trees::branches);
    m.def("fracture", &cracks::trace);
    m.def("regions", &cracks::regions);
    m.def("flame", &particles::flame);
    m.def("trail", &particles::trail);
    std::vector<int> widths{1};
#ifdef __AVX2__
    widths.push_back(4);
#ifdef __AVX512F__
    widths.push_back(8);
#endif
#elif defined(__aarch64__)
    widths.push_back(2);
#endif
    m.attr("widths") = py::cast(widths);
    m.def("run",
          [](const py::dict &config, Paths paths, bool ring, uint32_t seed, const py::object &g,
             const py::object &u, const py::object &v, int threads, int lanes) {
              if (threads < 1 || threads > 256)
                  throw py::value_error("invalid growth thread count");
              return simulate(std::move(paths), ring, Random{seed}, Settings(config), Field(g),
                              Field(u), Field(v), threads, lanes);
          });
}
