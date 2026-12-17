#pragma once
#include <array>

// Use the same random stream and periodic field sampling as fracture.
namespace trees {
static std::vector<Line> tiles(const py::dict &s, uint32_t seed, const py::object &driver) {
    Field guide(driver);
    int n = s["gridSize"].cast<int>();
    double probability = s["connectionProbability"].cast<double>(),
           influence = s["guideInfluence"].cast<double>(),
           width = s["strokeWidth"].cast<double>();
    py::gil_scoped_release release;
    Random random{seed};
    std::vector<Line> lines;
    if (n <= 0)
        return lines;
    std::vector<unsigned char> flags(2 * size_t(n) * (size_t(n) + 1));
    for (auto &flag : flags)
        flag = random() < probability;
    auto rows = flags.data(), cols = rows + flags.size() / 2;
    for (int y = 0; y < n; ++y)
        for (int x = 0; x < n; ++x) {
            std::array<Point, 4> ports;
            int count = 0;
            size_t i = size_t(y) * n + x;
            if (rows[i])
                ports[count++] = {.5, 0};
            if (rows[i + n])
                ports[count++] = {.5, 1};
            if (cols[i + y])
                ports[count++] = {0, .5};
            if (cols[i + y + 1])
                ports[count++] = {1, .5};
            // Even empty cells consume both draws.
            Point center{.25 + random() * .25 +
                             guide.sample<true>((x + .5) / n, (y + .5) / n) * influence,
                         .3 + random() * .4};
            for (int k = 0; k < (count == 2 ? 1 : count); ++k) {
                Point p = ports[k], end = count == 2 ? ports[1] : center;
                Point prev{(x + p.first) / n, (y + p.second) / n};
                for (int j = 1; j <= 12; ++j) {
                    double t = j / 12.;
                    auto curve = [&](int origin, double a, double b, double c) {
                        return (origin +
                                ((1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c)) /
                               n;
                    };
                    Point q{curve(x, p.first, center.first, end.first),
                            curve(y, p.second, center.second, end.second)};
                    lines.emplace_back(prev, q, t, int(i), width);
                    prev = q;
                }
            }
        }
    return lines;
}

struct Node {
    Point p;
    int parent;
    std::vector<int> children;
    int mass = 1;
};

static std::vector<Line> branches(const py::dict &s, uint32_t seed, const py::object &driver,
                                  const py::object &vx, const py::object &vy) {
    Field guide(driver), u(vx), v(vy);
    auto number = [&](const char *k) { return s[k].cast<double>(); };
    auto integer = [&](const char *k) { return s[k].cast<int>(); };
    int count = integer("attractorCount"), cap = integer("maxPoints"),
        limit = integer("maxChildren"), steps = integer("iterations");
    double spacing = number("minForkSpacing"), remove = number("removalDistance"),
           radius = number("attractionRadius"), flow = number("flowInfluence"),
           bias = number("upwardBias"), length = number("stepLength"),
           base = number("baseWidth"), scale = number("thicknessScale");
    Point start{number("startX"), number("startY")};
    py::gil_scoped_release release;
    Random random{seed};
    std::vector<Point> targets;
    for (int i = 0; i < count; ++i)
        targets.push_back({random(), random()});
    size_t kept = 0;
    for (auto p : targets)
        if (random() < .15 + .85 * guide.sample<true>(p.first, p.second))
            targets[kept++] = p;
    targets.resize(kept);
    std::vector<Node> nodes{{start, -1, {}}};
    std::vector<std::tuple<int, int, double>> stack;
    auto eligible = [&](int i) {
        auto size = int(nodes[i].children.size());
        if (limit && size >= limit)
            return false;
        if (size != 1 || !spacing)
            return true;
        stack.clear();
        stack.emplace_back(i, -1, 0);
        while (!stack.empty()) {
            int j, prev;
            double d;
            std::tie(j, prev, d) = stack.back();
            stack.pop_back();
            if (j != i && nodes[j].children.size() >= 2)
                return false;
            auto visit = [&](int k) {
                if (k < 0 || k == prev)
                    return;
                double total = d + std::hypot(nodes[j].p.first - nodes[k].p.first,
                                              nodes[j].p.second - nodes[k].p.second);
                if (total < spacing)
                    stack.emplace_back(k, j, total);
            };
            for (int k : nodes[j].children)
                visit(k);
            visit(nodes[j].parent);
        }
        return true;
    };
    for (int step = 0; step < steps && !targets.empty() && int(nodes.size()) < cap; ++step) {
        std::vector<unsigned char> can(nodes.size()), seen(nodes.size());
        std::vector<Point> forces(nodes.size());
        std::vector<int> order;
        for (size_t i = 0; i < nodes.size(); ++i)
            can[i] = eligible(i);
        kept = 0;
        for (auto p : targets) {
            double best = radius;
            int index = -1;
            bool keep = true;
            for (size_t i = 0; i < nodes.size(); ++i) {
                double dx = p.first - nodes[i].p.first, dy = p.second - nodes[i].p.second;
                double d = std::sqrt(dx * dx + dy * dy);
                if (d < remove) {
                    keep = false;
                    break;
                }
                if (can[i] && d < best) {
                    index = i;
                    best = d;
                }
            }
            if (!keep)
                continue;
            targets[kept++] = p;
            if (index < 0)
                continue;
            if (!seen[index]) {
                order.push_back(index);
                seen[index] = 1;
            }
            double dx = p.first - nodes[index].p.first, dy = p.second - nodes[index].p.second;
            double d = distance(dx, dy);
            if (!d)
                throw std::domain_error("coincident branch attractor");
            forces[index].first += dx / d;
            forces[index].second += dy / d;
        }
        targets.resize(kept);
        if (order.empty())
            break;
        // Recheck spacing after every competing parent has made its fork.
        for (int i : order) {
            if (int(nodes.size()) >= cap)
                break;
            if (!eligible(i))
                continue;
            auto [x, y] = nodes[i].p;
            auto [a, b] = forces[i];
            a += u.sample<true>(x, y) * flow;
            b += v.sample<true>(x, y) * flow - bias;
            double d = distance(a, b);
            if (!d)
                d = 1;
            Point q{std::clamp(x + a / d * length, 0., 1.),
                    std::clamp(y + b / d * length, 0., 1.)};
            nodes[i].children.push_back(nodes.size());
            nodes.push_back({q, i, {}});
        }
    }
    for (size_t i = nodes.size() - 1; i > 0; --i)
        nodes[nodes[i].parent].mass += nodes[i].mass;
    std::vector<Line> lines;
    for (size_t i = 1; i < nodes.size(); ++i)
        lines.emplace_back(nodes[nodes[i].parent].p, nodes[i].p, double(i) / nodes.size(),
                           int(i), base + std::sqrt(nodes[i].mass) * scale);
    return lines;
}
} // namespace trees
