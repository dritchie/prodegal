"""Diagnostic matches between saved compositions and equally sized samples.
Keep indices and comparisons private. Does not select artworks for the gallery.
"""
import importlib.util
import numpy as np
import json, sys
from pathlib import Path

module=importlib.util.spec_from_file_location("spatial_echo",Path(__file__).with_name("spatial-echo.py"))
echo=importlib.util.module_from_spec(module)
module.loader.exec_module(echo)
groups=json.loads((echo.saved/'analysis.json').read_text())['groups']
base=echo.features('saved')
for name in sys.argv[1:]:
    echo.stop()
    sample=echo.features(name)
    assert len(sample)==64
    sim=echo.similarities(np.concatenate([base,sample]))[:len(base),len(base):]
    hits=np.argmax(sim,axis=1)
    peaks=sim.max(1)
    summary=dict(median=float(np.median(peaks)),used=len(set(hits.tolist())),
                 groups={k:float(np.median(peaks[ids])) for k,ids in groups.items()},
                 matches=[(int(k),round(float(s),4)) for k,s in zip(hits,peaks)])
    dest=echo.out/('coverage-'+name+'.json')
    dest.with_suffix('.tmp').write_text(json.dumps(summary))
    dest.with_suffix('.tmp').replace(dest)
    print(name,round(summary['median'],3),summary['used'])
