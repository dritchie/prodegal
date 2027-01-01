"""Supervise native batches and read-only independent critiques. Resume at first missing review."""
import os, json, subprocess as sp, time, fcntl, shutil, signal, traceback
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
root=Path('../../dist/atelier/runs').resolve()
root.mkdir(exist_ok=True)
lock=open(root/'controller.lock','w')
fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
lock.write(str(os.getpid()))
lock.flush()
def log(*args):print(time.ctime(),*args,flush=True)
def stop(*args):raise SystemExit
signal.signal(signal.SIGTERM,stop)
def check():
 if (root/'STOP').exists():stop()
def run(args,timeout=600):
 check()
 with sp.Popen(args,start_new_session=True,stdin=sp.DEVNULL) as p:
  try:
   end=time.monotonic()+timeout
   while p.poll() is None:
    check()
    if time.monotonic()>end:raise TimeoutError(args[0])
    time.sleep(1)
   if p.returncode:raise RuntimeError((args[0],p.returncode))
  finally:
   if p.poll() is None:
    os.killpg(p.pid,signal.SIGTERM)
    try:p.wait(timeout=8)
    except sp.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL)
def save(path,data):
 tmp=path.with_suffix('.part')
 tmp.write_text(json.dumps(data,indent=2))
 tmp.replace(path)
def load(path):return json.loads(path.read_text())
def sheet(folder):
 out=folder/'sheet.jpg'
 if not out.exists():
  run(['montage',*[str(folder/f'{i:02}.png') for i in range(64)],'-tile','8x8','-geometry','200x200+2+2',str(folder/'sheet.tmp.jpg')])
  (folder/'sheet.tmp.jpg').replace(out)
 return out
def review(v,d,plan,history):
 refs=root/'references'
 index=load(refs/'index.json')
 panel=sum('coverage' in h for h in history)%len(index['panels'])
 families='radial lattice flow contours organic sparse texture relief'.split()
 previous=[h['coverage'] for h in history[-6:] if 'coverage' in h]
 trend={k:sum(bool(set(c[k])&set(h['strong'])) for c,h in [(h['coverage'],h) for h in history[-6:] if 'coverage' in h]) for k in families}
 # Show earlier artwork, withholding individual votes and batch scores.
 # Repeating those counts in the prompt can turn them into implicit quotas.
 prompt=f"""You are the independent art critic for the user's procedural artwork search. Review all 64 unfiltered draws. Attached in order are 64 visually stratified keeper anchors, 100 rotating keeper examples (panel {panel} of {len(index["panels"])} covering {index["total"]} distinct keepers in rotation), previous revision and current revision {v}. The rotating panel is 10x10 (00–99), all others 8x8 (00–63), row major. First 32 seeds matched, last 32 fresh. Inspect at least one strong and one weak current PNG at native size with view_image from {d}/NN.png. No edits, networking or delegation. Judge against keeper preferences: hierarchy, color, rhythm, scale, negative space, visual diversity, repetition and artifacts. Reward genuinely good novel compositions twice. Return only a JSON object with strong (array of integer IDs), novel (subset of strong), notes (short human-readable critique with specific IDs, tradeoffs and next hypothesis), and next (revised generator plan). Current plan {plan}. Prior scores are hidden. Next plan must have exactly layouts (4 to 8 entries drawn from delta, orbit, rift, tide, eclipse, fan, pool, allover, rosette, lattice, grain), finishes (4 to 8 entries drawn from plain, ridge, ink, cut, relief), radius .12 to .36, drift .15 to .9, cycles 1.5 to 6, scale .55 to 2. Duplicates weight sampling. Use at least three distinct layouts and two finishes. Test a meaningful structural change. Delta uses staggered islands, orbit inversion, rift a negative stripe, tide a bent stripe, eclipse a void, fan a pinched stripe, pool one soft mass. New options rosette (radial fold), lattice (wallpaper), grain (fine turbulence), relief (tactile shading). Test these when their families are missing, while keeping other layouts for novelty. Use two independent criteria, with neither allowed to excuse failure of the other.
1. Breadth. Compare BOTH reference panels to the whole batch. Include a coverage object with exactly these keys {families}, each an array of up to 4 representative current integer IDs or [] when absent. Assess radial symmetry and rings, geometric lattice or tiling, directional flow, contour linework, organic clusters, sparse luminous forms, fine allover texture, tactile depth or relief. Only count convincing structural matches, never just color. Include weak examples if representative, strong matches are tallied separately. Prior {len(previous)} reviewed batches with strong examples by category: {trend}. Also return breadth (text) citing anchor and rotating panel IDs, overrepresented, lost and missing styles including ones outside these categories. Distinguish a sampling gap from a generator limitation. Inspect studio.mjs if needed. Identify missing capabilities explicitly in a string field called gap and recommend an existing node or structural change. Make the next plan address a neglected family while retaining successful forms. Never claim full capability from a sample.
2. Novelty. Include originality (text) explaining novel IDs against keepers and recent draws, or why none qualify. Give double credit only to genuinely high-quality new spatial arrangements, never mere recolors, noise or defects. Reserve room for experimentation beyond keeper families. Do not trade away broad coverage for a high bonus. Do not treat the categories as exhaustive or equally frequent."""
 if 'splice' in plan:
  prompt=prompt.replace('First 32 seeds matched, last 32 fresh.', 'All 64 seeds fresh. Compare whole distributions.').replace('studio.mjs','forest.mjs')
  prompt=prompt[:prompt.index(' Next plan must')] + """ Next plan must change at least one of exactly three numbers: depth (integer 6–28, range of target node counts above four), splice (.1–.8 probability of replacing a keeper input with an independently sampled compatible expression), rarity (.1–3 weight favoring unseen operations and connections). The grammar is new, ignore old layout controls. Penalize blank fields, unstructured texture, and formulaic repetitions. """ + prompt[prompt.index('1. Breadth.'):]
 prompt+="""
Two more 8×8 reference sheets follow the current batch, gallery v7 and RL, in that order. Compare their compositional range to the current draws. Give specific examples of forms that are missing from the current set. Assess whether multiple hues contribute to grouping, hierarchy or depth. Call out clashes and effective restrained palettes too.
Judge each draw independently. There is no target count for either strong or novel. Every genuinely strong new composition counts twice. Include all that qualify, even if several belong to one family. If nothing qualifies, return an empty novel array. Do not read previous reviews or infer their scores."""
 # The constructor mix changes over time. Report the actual number of
 # draws that depend on the feedback, without sharing any image labels.
 if 'splice' in plan:
  adjustable=sum('current' in load(d/f'{i:02}.json').get('lineage',{}) for i in range(64))
  prompt+=f"The adjustable parameters affected {adjustable} draws in this batch. The other {64-adjustable} use independently planned constructions. When assessing breadth, also describe arrangements outside the eight labels and any repeated silhouettes."
 prompt+="\nBefore returning the JSON, cross-check every novel ID against strong. A novel work is always also strong. List each such ID once in both arrays. Leave merely unfamiliar or unsuccessful compositions out of novel."
 result=d/'response.txt'
 panels=[refs/'anchors.jpg',refs/f'{panel}.jpg',sheet(root/str(v-1)),sheet(d),sheet(root/'gallery'),sheet(root/'rl')]
 run(['codex','exec','--ephemeral','--no-subagents','--sandbox','read-only','-o',str(result),*[part for p in panels for part in ('-i',str(p))],'--',prompt])
 raw=result.read_text()
 data=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
 for key in ('strong','novel'):
  ids=data[key]
  if not isinstance(ids,list) or not all(type(i)==int and 0<=i<64 for i in ids) or len(set(ids))!=len(ids):raise ValueError(key)
 missing=set(data['novel'])-set(data['strong'])
 if missing:raise ValueError(f'Novel IDs missing from strong in batch {v}: {sorted(missing)}')
 if not isinstance(data['notes'],str):raise ValueError('review notes')
 if set(data['coverage'])!=set(families):raise ValueError('missing coverage')
 for ids in data['coverage'].values():
  if not isinstance(ids,list) or len(ids)>4 or not all(type(i)==int and 0<=i<64 for i in ids):raise ValueError('coverage evidence')
 for k in ['breadth','originality','gap']:
  if not isinstance(data[k],str) or not data[k].strip():raise ValueError(k)
 data['panel']=panel
 data['reviewProtocol']='six-panels-no-prior-scores'
 data['previousStrongBatches']=trend
 data['previousBatchCount']=len(previous)
 n=data['next']
 if set(n)!=set(plan) or n==plan:raise ValueError('plan')
 if 'splice' in plan:
  if not (type(n['depth'])==int and 6<=n['depth']<=28 and .1<=n['splice']<=.8 and .1<=n['rarity']<=3):raise ValueError('forest')
  return data
 for k,choices,count in [('layouts','delta orbit rift tide eclipse fan pool allover rosette lattice grain',3),('finishes','plain ridge ink cut relief',2)]:
  if not (isinstance(n[k],list) and 4<=len(n[k])<=8 and len(set(n[k]))>=count and set(n[k])<=set(choices.split())):raise ValueError(k)
 for k,lo,hi in [('radius',.12,.36),('drift',.15,.9),('cycles',1.5,6),('scale',.55,2)]:
  if not lo<=n[k]<=hi:raise ValueError(k)
 return data
v=1179
history=[]
delay=5
while True:
 check()
 try:
  d=root/str(v)
  d.mkdir(exist_ok=True)
  reviewfile=d/'review.json'
  if not reviewfile.exists():
   if shutil.disk_usage(root).free<15*1024**3:raise RuntimeError('low disk space')
   plan=history[-1]['next'] if history else dict(layouts=['delta','orbit','rift','tide'],finishes=['plain','ink','ridge','plain'],radius=.22,drift=.48,cycles=3.2,scale=1)
   if (d/'plan.json').exists():plan=load(d/'plan.json')
   else:
    if 'splice' not in plan:plan=dict(depth=18,splice=.35,rarity=1.2)
    save(d/'plan.json',plan)
   log('render',v)
   run(['bash','atelier.sh',str(v)])
   log('review',v)
   save(reviewfile,review(v,d,plan,history))
  history.append(load(reviewfile))
  if not (root/str(v+1)/'review.json').exists():
   save(root/'latest.json',{'revision':v})
   log('verified',v)
  v+=1
  delay=5
 except Exception:
  traceback.print_exc()
  log('retry in seconds',delay)
  for _ in range(delay):check();time.sleep(1)
  delay=min(delay*2,300)
