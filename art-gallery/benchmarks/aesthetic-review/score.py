"""Score a fixed manifest in a fresh process; no fitting or image selection.

Run once per model, sequentially, with rendering/downloads already finished.
Metal timing is synchronized. RSS and Metal memory overlap on unified-memory
machines: report separately, never add. Downloads are excluded from load time.
"""
import argparse, gc, hashlib, importlib.util, json, os, platform, resource
import statistics, subprocess, sys, threading, time
from pathlib import Path
import numpy as np
import psutil
import torch
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('model', choices=['artclip', 'v25', 'nima', 'musiq', 'topiq'])
parser.add_argument('--report', type=Path, required=True)
parser.add_argument('--assets', type=Path, required=True)
parser.add_argument('--limit', type=int, default=0)
parser.add_argument('--device', default='mps', choices=['mps', 'cpu'])
args = parser.parse_args()
torch.set_num_threads(4)
torch.manual_seed(0)
device = args.device
if device == 'mps' and not torch.backends.mps.is_available():
    raise RuntimeError('Metal unavailable. Run with GPU access; do not silently benchmark CPU.')
manifest = json.loads((args.report / 'manifest.json').read_text())
rows = manifest['rows'][:args.limit or None]
process = psutil.Process()
peaks = {'rss': 0, 'mps_driver': 0, 'mps_tensor': 0}
sampling = True
def sample():
    peaks['rss'] = max(peaks['rss'], process.memory_info().rss)
    if device == 'mps':
        peaks['mps_driver'] = max(peaks['mps_driver'], torch.mps.driver_allocated_memory())
        peaks['mps_tensor'] = max(peaks['mps_tensor'], torch.mps.current_allocated_memory())
def monitor():
    while sampling:
        sample(); time.sleep(.02)
def sync():
    if device == 'mps': torch.mps.synchronize()
thread = threading.Thread(target=monitor, daemon=True); thread.start()
baseline_rss = process.memory_info().rss
load_start = time.perf_counter()
if args.model == 'artclip':
    # Import only the authors' model definitions; avoid training/tokenizer deps.
    path = args.assets / 'APDDv2/models/clip/model.py'
    spec = importlib.util.spec_from_file_location('artclip_original_model', path)
    original = importlib.util.module_from_spec(spec); spec.loader.exec_module(original)
    checkpoint = args.assets / 'artclip-score.pth'
    state = torch.load(checkpoint, map_location='cpu', weights_only=True)
    visual_state = {k.removeprefix('aesclip.visual.'): v for k,v in state.items() if k.startswith('aesclip.visual.')}
    width = visual_state['conv1.weight'].shape[0]
    patch = visual_state['conv1.weight'].shape[-1]
    layers = len({k.split('.')[2] for k in visual_state if k.startswith('transformer.resblocks.')})
    resolution = round((visual_state['positional_embedding'].shape[0]-1)**.5)*patch
    visual = original.VisionTransformer(resolution, patch, width, layers, width//64, visual_state['proj'].shape[1])
    visual.load_state_dict(visual_state, strict=True)
    head = torch.nn.Linear(width, 1)
    head.load_state_dict({'weight':state['mlp.0.weight'],'bias':state['mlp.0.bias']},strict=True)
    model = torch.nn.Sequential(visual, head).float().eval().to(device)
    from torchvision.transforms import Compose, Resize, CenterCrop, ToTensor, Normalize, InterpolationMode
    transform = Compose([Resize(resolution,interpolation=InterpolationMode.BICUBIC),CenterCrop(resolution),ToTensor(),Normalize((.48145466,.4578275,.40821073),(.26862954,.26130258,.27577711))])
    preprocess = lambda im: transform(im).unsqueeze(0)
    forward = lambda x: model(x).reshape(-1)[0]*10 # Authors' demo.py reporting scale.
    provenance = {'repository':'https://github.com/BestiVictory/APDDv2','revision':subprocess.check_output(['git','-C',str(args.assets/'APDDv2'),'rev-parse','HEAD'],text=True).strip(),'checkpoint':checkpoint.name,'inputResolution':resolution,'scoreTransform':'Raw regression output multiplied by 10, as in authors demo.py; no clipping.','implementation':'Original VisionTransformer (unprojected 768-D output), strict visual/head checkpoint loads; unused text encoder omitted.'}
    del state, visual_state; gc.collect()
elif args.model == 'v25':
    from aesthetic_predictor_v2_5 import AestheticPredictorV2_5Model, AestheticPredictorV2_5Processor
    checkpoint = args.assets / 'v25/model.safetensors'
    model = AestheticPredictorV2_5Model.from_pretrained(args.assets/'v25',local_files_only=True).float().eval().to(device)
    processor = AestheticPredictorV2_5Processor.from_pretrained(args.assets/'v25',local_files_only=True)
    preprocess = lambda im: processor(images=im,return_tensors='pt')['pixel_values']
    forward = lambda x: model(x).logits.reshape(-1)[0]
    provenance = {'repository':'https://github.com/discus0434/aesthetic-predictor-v2-5','packageVersion':__import__('importlib.metadata',fromlist=['version']).version('aesthetic-predictor-v2-5'),'encoder':'google/siglip-so400m-patch14-384','inputResolution':384,'scoreTransform':'Unmodified regression output; no clipping.'}
else:
    import pyiqa
    from torchvision.transforms.functional import to_tensor
    metric_name = {'nima':'nima','musiq':'musiq-ava','topiq':'topiq_iaa'}[args.model]
    checkpoint = args.assets / (metric_name+'.pth')
    if not checkpoint.exists(): raise RuntimeError('Prepare/cache model weights before benchmarking.')
    metric = pyiqa.create_metric(metric_name, device=device)
    model = metric.net.float().eval().to(device)
    model.load_state_dict(torch.load(checkpoint,map_location='cpu',weights_only=True),strict=True)
    preprocess = lambda im: to_tensor(im).unsqueeze(0)
    forward = lambda x: model(x).reshape(-1)[0]
    provenance = {'repository':'https://github.com/chaofengc/IQA-PyTorch','packageVersion':pyiqa.__version__,'metric':metric_name,'inputResolution':{'nima':299,'musiq':'224 / 384 / native multiscale','topiq':384}[args.model],'scoreTransform':'Unmodified AVA mean aesthetic rating (1–10); higher is better.','implementation':'PyIQA native network and internal evaluation preprocessing, RGB tensor input; no resize outside model.'}
sync(); load_seconds = time.perf_counter()-load_start; sample()
load_peaks = dict(peaks)
parameter_count = sum(p.numel() for p in model.parameters())
def predict(row):
    with Image.open(args.report/row['image']) as im:
        x = preprocess(im.convert('RGB')).to(device=device,dtype=torch.float32)
    y = forward(x); sync()
    value = float(y.cpu())
    if not np.isfinite(value): raise ValueError(f'Nonfinite score: {row["id"]}')
    return value
with torch.inference_mode():
    warm_start = time.perf_counter()
    for row in rows[:3]: predict(row)
    warm_seconds = time.perf_counter()-warm_start
    peaks.update(rss=0,mps_driver=0,mps_tensor=0); sample()
    results=[]; run_start=time.perf_counter()
    for i,row in enumerate(rows):
        start=time.perf_counter(); value=predict(row); elapsed=time.perf_counter()-start
        results.append({'id':row['id'],'score':value,'seconds':elapsed}); sample()
        if (i+1)%20==0: print(args.model,i+1,len(rows),round(value,4),round(elapsed,3),flush=True)
    total_seconds=time.perf_counter()-run_start
    inference_peaks=dict(peaks)
    # Repeatability checks use three well-separated inputs, outside timed run.
    selected=[rows[0],rows[len(rows)//2],rows[-1]]
    repeat=[{'id':r['id'],'score':predict(r)} for r in selected]
    # CPU parity catches unsupported/silent device differences; outside benchmark.
    model.to('cpu'); device='cpu'
    cpu=[{'id':r['id'],'score':predict(r)} for r in selected]
sampling=False;thread.join()
timings=[r['seconds'] for r in results]
provenance['checkpointSHA256']=hashlib.file_digest(checkpoint.open('rb'),'sha256').hexdigest()
benchmark={'device':args.device,'dtype':'float32','batchSize':1,'cpuThreads':4,'images':len(rows),'cachedLoadSeconds':load_seconds,'warmupImages':min(3,len(rows)),'warmupSeconds':warm_seconds,'scoringTotalSeconds':total_seconds,'meanSeconds':statistics.mean(timings),'medianSeconds':statistics.median(timings),'p95Seconds':float(np.percentile(timings,95)),'imagesPerSecond':len(rows)/total_seconds,'parameterCount':parameter_count,'baselineRSSBytes':baseline_rss,'loadPeak':load_peaks,'inferencePeak':inference_peaks,'timingScope':'Image decode + native model preprocessing + device transfer + forward pass + synchronized scalar readback. Excludes downloads, model loading, warmup, and validation.','memoryScope':'Process RSS and Metal allocation sampled every 20 ms and after each image. Metal includes allocator/driver memory. They overlap on unified memory; do not sum. Load and inference sampled peaks reported separately.'}
output={'model':args.model,'provenance':provenance,'benchmark':benchmark,'hardware':{'chip':subprocess.check_output(['sysctl','-n','machdep.cpu.brand_string'],text=True).strip(),'ramBytes':psutil.virtual_memory().total,'os':platform.platform(),'python':platform.python_version(),'torch':torch.__version__},'validation':{'repeat':repeat,'cpu':cpu},'results':results}
(args.report/f'{args.model}-scores.json').write_text(json.dumps(output,indent=2))
print(json.dumps(benchmark,indent=2),flush=True)
