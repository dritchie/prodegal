import json,sys
sys.path.insert(0,'../../../../renderer')
from renderer import Renderer
from grammar_pilot_guard import guard_palette
guard_palette()
rows=json.load(open('pilot50/baseline/b27/diagnose.json'))
with Renderer('cuda',microbatch=16,cpu_workers=4,resolution=384) as renderer:
    for i in range(64,72):
        try:renderer.render([rows[i]['g']])
        except ValueError as e:print(i,str(e))
    print(renderer.render([rows[64]['g']])[0].shape)
