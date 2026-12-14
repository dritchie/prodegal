"""Restore ignored replay files, per-image manifests and CSV from retained assets."""
from pathlib import Path
import csv
import gzip
import hashlib
import io
import json

root = Path(__file__).resolve().parent
out = root.parents[2] / 'dist' / 'title-bank'
manifest = json.loads((out / 'manifest.json').read_text())
programs = json.loads(gzip.decompress((root / 'replay-programs.json.gz').read_bytes()))
expected = {Path(row['program']).name for row in manifest['rows']}
assert set(programs) == expected, 'Replay archive does not match the manifest'
# Validate every archived recipe before writing anything.
for row in manifest['rows']:
    data = programs[Path(row['program']).name].encode()
    assert hashlib.sha256(data).hexdigest() == row['programSha256'], row['seed']


def restore(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        # Existing artifacts may contain local work; never overwrite them.
        return
    path.write_bytes(data)


for row in manifest['rows']:
    restore(out / 'programs' / Path(row['program']).name,
            programs[Path(row['program']).name].encode())
    restore(root / 'manifests' / f"{row['number']}.json", json.dumps(row).encode())

bank = json.loads((out / 'titles.json').read_text())
buffer = io.StringIO(newline='')
writer = csv.writer(buffer, quoting=csv.QUOTE_ALL, lineterminator='\n')
writer.writerow(['title_id', 'artwork_number', 'seed', 'title', 'image', 'sampling'])
for row in bank['rows']:
    for index, title in enumerate(row['titles']):
        writer.writerow([f"{row['seed']}-{index + 1:02}", row['number'], row['seed'],
                         title, row['image'], row['sampling']])
restore(out / 'titles.csv', buffer.getvalue().encode())
print(f"Validated {len(programs)} archived recipes; restored missing local artifacts.")
