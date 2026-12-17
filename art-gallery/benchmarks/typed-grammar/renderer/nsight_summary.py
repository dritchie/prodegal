"""Summarize an Nsight Systems SQLite export of benchmark.py --trace."""

import json
import sqlite3
import sys

db = sqlite3.connect(sys.argv[1])


def summary(table, where="1"):
    count, ms = db.execute(f"SELECT COUNT(*), SUM(end-start)/1e6 FROM {table} WHERE {where}").fetchone()
    return dict(count=count, ms=ms or 0.0)


kernel = "CUPTI_ACTIVITY_KIND_KERNEL"
runtime = "CUPTI_ACTIVITY_KIND_RUNTIME"
copy = "CUPTI_ACTIVITY_KIND_MEMCPY"
result = dict(kernels=summary(kernel), copies=summary(copy), runtime=summary(runtime))
result["api"] = [
    dict(name=name, count=count, ms=ms)
    for name, count, ms in db.execute(f"""
 SELECT value,count(*),sum(end-start)/1e6 AS ms FROM {runtime} JOIN StringIds ON nameId=id
 GROUP BY value ORDER BY ms DESC LIMIT 12""")
]
result["graphs"] = {}
for name, start, end in db.execute(
    "SELECT text,start,end FROM NVTX_EVENTS WHERE end IS NOT NULL AND text LIKE '%-%'"
):
    result["graphs"][name] = dict(
        ms=(end - start) / 1e6,
        **{
            key: summary(table, f"start BETWEEN {start} AND {end}")
            for key, table in [("kernels", kernel), ("copies", copy)]
        },
    )
print(json.dumps(result, indent=2))
