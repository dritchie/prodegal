"""Joint utility in raw ArtiCLIP points for a fixed abstraction library."""
import numpy as np
from style_metrics import ops

# A one percentage point gain on every axis earns 0.1 ArtiCLIP points.
WEIGHTS = dict(image=3., graph=3., color=2., styles=1., ops=1.)
FLOOR = .95

def utility(score_gain, node_ratio, retention):
    return (score_gain - 2*np.maximum(0, np.log2(node_ratio))
            + sum(weight*(retention[key]-1) for key,weight in WEIGHTS.items()))

def weighted_variety(rows):
    """Precompute geometry once. Each proposal changes the mass at each point."""
    def distances(z):
        return np.maximum(0, 1-z@z.T)

    def nearest(d):
        np.fill_diagonal(d, np.inf)
        values = d.min(axis=1)
        order = np.argsort(values)
        def median(w):
            # Interpolate at the midpoints of the weighted CDF. Equal weights
            # reproduce the ordinary median, including even-sized batches.
            mass = w[:,order]
            centers = mass.cumsum(axis=1) - mass/2
            return np.array([np.interp(.5, c, values[order]) for c in centers])
        return median

    keys = sorted(set().union(*(r['g'] for r in rows)))
    features = np.array([[r['g'].get(k,0) for k in keys] for r in rows],float)
    graph = nearest(np.sqrt(distances(np.sqrt(features/features.sum(axis=1,keepdims=True)))))
    image = nearest(distances(np.array([r['e'] for r in rows])))
    color = np.triu(np.sqrt(distances(np.sqrt([r['h'] for r in rows]))),1)
    styles = sorted({r['style'] for r in rows})
    style = np.array([[r['style']==k for k in styles] for r in rows],float)
    usage = np.array([['node:'+k in r['g'] for k in ops] for r in rows],float)

    def effective(counts):
        return counts.sum(axis=1)**2 / (counts*counts).sum(axis=1)

    def measure(w):
        pair = 2*((w@color)*w).sum(axis=1)/(1-(w*w).sum(axis=1))
        return dict(color=pair, image=image(w), graph=graph(w),
                    styles=effective(w@style), ops=effective(w@usage))
    return measure
