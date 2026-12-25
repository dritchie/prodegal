"""Build the optional full CUDA comparison index after the laptop mirror completes."""
import json
import numpy as np
from PIL import Image
from number_publish import root

def build():
    summary = json.loads((root/'numbers.json').read_bytes())
    result = summary['paired/result.json']
    def pixels(i):
        with Image.open(root/f'paired-{i}.png') as image:
            return np.asarray(image, dtype=np.float32)
    pairs = []
    for i in range(0, result['n'], 2):
        if all((root/f'paired-{j}.png').exists() for j in (i,i+1)):
            error = float(np.abs(pixels(i)-pixels(i+1)).mean())
            pairs.append(dict(id=i//2, left=i, right=i+1, mae=error))
    assert len(pairs) == result['pairs']
    np.testing.assert_allclose(np.quantile([p['mae'] for p in pairs],[.5,.9,.99,1]),result['mae_quantiles'])
    (root/'comparison.json').write_text(json.dumps(dict(pairs=pairs, stats=result['mae_quantiles'])))

if __name__ == '__main__':
    build()
