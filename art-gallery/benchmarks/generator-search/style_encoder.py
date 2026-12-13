"""Image-only zero-shot style classification with reusable SigLIP 2 features."""
from functools import lru_cache
from pathlib import Path
import hashlib
import json
import os
import sqlite3

import numpy as np
from PIL import Image

MODEL = 'google/siglip2-base-patch16-224'
REVISION = '75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'
NAMES = ['Sculptural','Painterly','Illustrative','Graphic','Atmospheric']
PROMPTS = dict(zip(NAMES, [
['three dimensional sculpted relief with shadows and highlights','a shiny textured surface with raised ridges and depth','three dimensional forms with raised edges illuminated from the side'],
['streaks of flowing paint in a painterly texture','swirling brush strokes like marbled pigments','expressive flowing lines of paint and visible brush marks'],
['a line drawing with intricate outlines','a pattern of thin contour lines on a flat background','pen strokes and hatching like a detailed engraving'],
['bold silhouettes and large areas of flat color','clean hard edged shapes in solid colors','a simple two dimensional geometric pattern with crisp edges'],
['soft glowing colors in a hazy gradient','a nebula with floating veils of translucent light','a cloud of translucent light with a wispy outline']], strict=True))
TEMPERATURE = 1.0
SIGNATURE = hashlib.sha256(json.dumps([MODEL, REVISION, PROMPTS, TEMPERATURE]).encode()).hexdigest()

def normalize(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)

def probabilities(images, text, scale, temperature=TEMPERATURE):
    # Average unit prompts, then renormalize each class prototype. The common
    # sigmoid bias cancels when comparing the five logits via softmax.
    logits = normalize(images) @ normalize(normalize(text).mean(axis=1)).T
    logits = logits.astype(np.float64)
    w = np.exp((logits-logits.max(axis=1,keepdims=True))*scale/temperature)
    return w / w.sum(axis=1,keepdims=True)

@lru_cache(None)
def encoder():
    import torch
    from transformers import AutoModel, AutoProcessor
    torch.set_num_threads(4)
    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
    cache_dir = Path(os.environ.get('HF_HOME','/private/tmp/prodegal-aesthetic/hf'))/'hub'
    processor = AutoProcessor.from_pretrained(MODEL, revision=REVISION, cache_dir=cache_dir, local_files_only=True)
    model = AutoModel.from_pretrained(MODEL, revision=REVISION, cache_dir=cache_dir, local_files_only=True).eval().to(device)
    return processor, model, device

def unit(output):
    import torch
    values = getattr(output, 'pooler_output', output)
    return torch.nn.functional.normalize(values.float(),dim=-1).cpu().numpy()

def encode_text(prompts):
    import torch
    processor, model, device = encoder()
    phrases = [s for group in prompts.values() for s in group]
    batch = processor(text=phrases, padding='max_length', max_length=64,
                      truncation=True, return_tensors='pt').to(device)
    with torch.inference_mode():
        text = unit(model.get_text_features(**batch))
        return text.reshape(len(prompts), -1, text.shape[-1]), model.logit_scale.exp().item()

def encode_images(paths):
    import torch
    processor, model, device = encoder()
    images = []
    for path in paths:
        with Image.open(path) as im:
            images.append(im.convert('RGB'))
    batch = processor(images=images, return_tensors='pt').to(device)
    with torch.inference_mode():
        return unit(model.get_image_features(**batch))

@lru_cache(None)
def cache():
    folder = Path(os.environ.get('PRODEGAL_STYLE_CACHE','/private/tmp/prodegal-aesthetic/styles'))
    folder.mkdir(parents=True,exist_ok=True)
    db = sqlite3.connect(folder/(REVISION+'.sqlite'), timeout=60)
    db.execute('CREATE TABLE IF NOT EXISTS features (key TEXT PRIMARY KEY, vector BLOB)')
    return db

@lru_cache(8192)
def digest(path, size, modified):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def embeddings(paths):
    db = cache()
    keys = [digest(p, p.stat().st_size, p.stat().st_mtime_ns) for p in paths]
    vectors = {}
    missing = {}
    for key,p in zip(keys,paths):
        row = db.execute('SELECT vector FROM features WHERE key=?',(key,)).fetchone()
        if row:
            vectors[key] = np.frombuffer(row[0], dtype=np.float32)
        else:
            missing[key] = p
    for start in range(0,len(missing),32):
        batch = list(missing)[start:start+32]
        values = encode_images([missing[k] for k in batch])
        if not np.isfinite(values).all():
            raise ValueError('Nonfinite image embedding')
        with db:
            db.executemany('INSERT OR REPLACE INTO features VALUES (?,?)',
                           [(k,v.tobytes()) for k,v in zip(batch,values,strict=True)])
        vectors.update(zip(batch,values))
    return np.stack([vectors[k] for k in keys])

@lru_cache(None)
def prototypes():
    db = cache()
    row = db.execute('SELECT vector FROM features WHERE key=?', (SIGNATURE,)).fetchone()
    if row:
        values = np.frombuffer(row[0], dtype=np.float32)
        return values[1:].reshape(len(NAMES),len(PROMPTS[NAMES[0]]),-1), float(values[0])
    text, scale = encode_text(PROMPTS)
    with db:
        values = np.concatenate(([scale], text.ravel())).astype(np.float32)
        db.execute('INSERT OR REPLACE INTO features VALUES (?,?)', (SIGNATURE, values.tobytes()))
    return text, scale

def classify(paths):
    return probabilities(embeddings(paths), *prototypes()).astype(float)
