#pragma once
#include <array>

// Each grid edge owns one crossing. Do not merge coincident crossings on
// different edges: they can belong to different paths at exactly the level.
static Paths contours(const Field::Array &grid, double level) {
    if (grid.ndim() != 2 || grid.shape(0) != grid.shape(1) || grid.shape(0) > 16384)
        throw py::value_error("invalid contour grid");
    int n = grid.shape(0);
    auto a = grid.data();
    py::gil_scoped_release release;
    struct Vertex {
        Point p;
        int first = -1, second = -1;
    };
    struct Edge {
        int u, v;
        bool used = false;
    };
    std::vector<Vertex> vertices(2 * n * n);
    std::vector<int> order;
    std::vector<Edge> edges;
    auto attach = [&](int k) {
        auto &v = vertices[k];
        if (v.first < 0) {
            order.push_back(k);
            v.first = edges.size();
        } else
            v.second = edges.size();
    };
    for (int y = 0; y < n - 1; ++y)
        for (int x = 0; x < n - 1; ++x) {
            int i = y * n + x;
            int corners[] = {i, i + 1, i + n + 1, i + n};
            // Even IDs denote horizontal edges, odd IDs vertical ones.
            int ids[] = {2 * i, 2 * (i + 1) + 1, 2 * (i + n), 2 * i + 1};
            int cross[4], count = 0;
            for (int k = 0; k < 4; ++k) {
                int u = corners[k], v = corners[(k + 1) % 4];
                if ((a[u] >= level) == (a[v] >= level))
                    continue;
                int id = ids[k];
                if (vertices[id].first < 0) {
                    double t = (level - a[u]) / (a[v] - a[u]);
                    vertices[id].p = {(u % n + (v % n - u % n) * t) / n,
                                      (u / n + (v / n - u / n) * t) / n};
                }
                cross[count++] = id;
            }
            if (count == 4 && (a[i] - level) * (a[i + n + 1] - level) <
                                  (a[i + 1] - level) * (a[i + n] - level))
                std::rotate(cross + 1, cross + 3, cross + 4);
            for (int k = 0; k < count; k += 2) {
                attach(cross[k]);
                attach(cross[k + 1]);
                edges.push_back({cross[k], cross[k + 1]});
            }
        }
    Paths paths;
    auto walk = [&](int start) {
        int k = start;
        std::vector<Point> points;
        bool closed = false;
        while (true) {
            auto &v = vertices[k];
            int e = edges[v.first].used ? v.second : v.first;
            if (e < 0 || edges[e].used)
                break;
            if (points.empty())
                points.push_back(v.p);
            auto &edge = edges[e];
            edge.used = true;
            k = edge.u == k ? edge.v : edge.u;
            if (k == start) {
                closed = true;
                break;
            }
            auto p = vertices[k].p;
            if (std::hypot(p.first - points.back().first, p.second - points.back().second) >
                1e-10)
                points.push_back(p);
        }
        if (points.size() >= size_t(2 + closed))
            paths.emplace_back(std::move(points), closed);
    };
    // Match insertion order: open paths first, then closed loops.
    for (int k : order)
        if (vertices[k].second == -1)
            walk(k);
    for (auto &edge : edges)
        if (!edge.used)
            walk(edge.u);
    return paths;
}
