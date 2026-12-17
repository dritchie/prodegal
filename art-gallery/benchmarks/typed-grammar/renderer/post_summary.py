"""Map Nsight Systems kernels to the dispatch active when CUDA launched them."""

import json
import sqlite3
import sys
from bisect import bisect_right
from collections import defaultdict

db = sqlite3.connect(sys.argv[1])
spans = list(
    db.execute("""
SELECT start,end,text FROM NVTX_EVENTS
WHERE text LIKE 'dispatch/%' AND end IS NOT NULL ORDER BY start""")
)
starts = [row[0] for row in spans]
ops = defaultdict(lambda: [0, 0.0])
busy = last = 0
for start, end, launch in db.execute("""
SELECT k.start,k.end,r.start FROM CUPTI_ACTIVITY_KIND_KERNEL k
LEFT JOIN CUPTI_ACTIVITY_KIND_RUNTIME r USING(correlationId) ORDER BY k.start"""):
    i = bisect_right(starts, launch or -1) - 1
    op = spans[i][2][9:] if i >= 0 and launch < spans[i][1] else "other"
    ops[op][0] += 1
    ops[op][1] += (end - start) / 1e6
    busy += max(0, end - max(last, start))
    last = max(last, end)
api = list(
    db.execute("""
SELECT value,count(*),sum(end-start)/1e6 AS ms FROM CUPTI_ACTIVITY_KIND_RUNTIME
JOIN StringIds ON nameId=id GROUP BY value ORDER BY ms DESC LIMIT 10""")
)
host = defaultdict(float)
for start, end, name in spans:
    host[name[9:]] += (end - start) / 1e6
print(
    json.dumps(
        {
            "ops": ops,
            "dispatch_ms": host,
            "api": api,
            "busy_ms": busy / 1e6,
            "span_ms": (spans[-1][1] - starts[0]) / 1e6,
        }
    )
)
