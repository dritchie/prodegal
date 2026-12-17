"""Compare two graph15 sampling runs. Write stdout to graph-training/fluid-context.json."""
import json
import statistics
import sys
from pathlib import Path


def load(run):
    raw = Path(run) / "raw"
    config = json.loads((raw / "config.json").read_text())
    config.setdefault("structured", False)  # Original typed run predates the flag.
    samples = {}
    for line in (raw / "outputs.jsonl").read_text().splitlines():
        row = json.loads(line)
        key = row["temp"], row["index"]
        ids = row["ids"]
        assert key not in samples and ids[0] == 1 and 2 not in ids[:-1]
        assert len(ids) <= config["context"]
        assert ids[-1] == 2 or len(ids) == config["context"]
        samples[key] = ids
    return config, samples


def summarize(samples, temp):
    rows = [ids for (t, _), ids in samples.items() if temp is None or temp == t]
    stopped = [r for r in rows if r[-1] != 2]
    return dict(draws=len(rows), truncated=len(stopped),
                tokens=sum(map(len, rows)), lost=sum(map(len, stopped)),
                median=statistics.median(len(r) for r in rows if r[-1] == 2))


if __name__ == "__main__":
    before, after = sys.argv[1:]
    config, old = load(before)
    current, new = load(after)
    assert config == current and old.keys() == new.keys()
    assert len(old) == 1536
    print(json.dumps(dict(config=config, rows=[
        dict(temp=t, before=summarize(old, t), after=summarize(new, t))
        for t in (1, .85, None)])))
