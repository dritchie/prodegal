"""CUDA LoRA, original Qwen language weights, completion-only loss, fixed holdout.

A full run cycles all 16 targets for all 800 training artworks per epoch.
Validation chooses the adapter. This program never reads the test split.
"""
import argparse
import hashlib
import json
import math
import os
import random
import time
from pathlib import Path

import torch
import torch.nn.functional as F
from peft import LoraConfig, get_peft_model
from safetensors.torch import load_file
from transformers import Qwen3_5ForCausalLM, Qwen3_5TextConfig


def load_model(directory):
    config = Qwen3_5TextConfig(**json.loads((directory / 'config.json').read_text())['text_config'])
    config.use_cache = False
    model, info = Qwen3_5ForCausalLM.from_pretrained(
        directory, config=config, dtype=torch.bfloat16, attn_implementation='sdpa',
        key_mapping={r'^model\.language_model\.': 'model.'}, output_loading_info=True,
        local_files_only=True, use_kernels=False)
    assert not info.get('missing_keys'), info
    assert not info.get('mismatched_keys'), info
    assert not info.get('error_msgs'), info
    assert not any('visual' in n for n, _ in model.named_parameters())
    return model.to('cuda')


def collate(rows):
    length = max(len(r['tokens']) for r in rows)
    ids = torch.zeros((len(rows), length), dtype=torch.long, device='cuda')
    mask = torch.zeros_like(ids)
    positions, targets = [], []
    for i, row in enumerate(rows):
        n, offset = len(row['tokens']), row['offset']
        assert 0 < offset < n <= 256
        assert row['target_index'] not in row['context_indices']
        ids[i, :n] = torch.tensor(row['tokens'], device='cuda')
        mask[i, :n] = 1
        positions.extend((i, j - 1) for j in range(offset, n))
        targets.extend(row['tokens'][offset:])
    return ids, mask, torch.tensor(positions, device='cuda'), torch.tensor(targets, device='cuda')


def title_loss(model, rows, dense=False):
    ids, mask, positions, targets = collate(rows)
    base = model.get_base_model() if hasattr(model, 'get_base_model') else model
    hidden = base.model(input_ids=ids[:, :-1], attention_mask=mask[:, :-1],
                        use_cache=False).last_hidden_state
    if dense:
        logits = base.lm_head(hidden)[positions[:, 0], positions[:, 1]]
    else:
        logits = base.lm_head(hidden[positions[:, 0], positions[:, 1]])
    return F.cross_entropy(logits.float(), targets, reduction='sum'), targets.numel()


def batches(rows, size, seed=None):
    indices = sorted(range(len(rows)), key=lambda i: len(rows[i]['tokens']))
    result = [[rows[i] for i in indices[j:j + size]] for j in range(0, len(indices), size)]
    if seed is not None:
        random.Random(seed).shuffle(result)
    return result


@torch.no_grad()
def validate(model, rows, size):
    model.eval()
    total, count = 0.0, 0
    for batch in batches(rows, size):
        loss, n = title_loss(model, batch)
        total += loss.item()
        count += n
    return total / count


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--root', type=Path, default=Path.home() / 'prodegal')
    p.add_argument('--name', default='full-lora-v1')
    p.add_argument('--epochs', type=int, default=3)
    p.add_argument('--batch', type=int, default=8)
    p.add_argument('--accumulation', type=int, default=4)
    p.add_argument('--eval-every', type=int, default=100)
    p.add_argument('--patience', type=int, default=3)
    p.add_argument('--smoke-steps', type=int, default=0)
    p.add_argument('--resume-from', type=Path)
    a = p.parse_args()
    assert torch.cuda.is_available() and torch.cuda.is_bf16_supported()
    # Keep room for the desktop and avoid exhausting a shared 24 GB GPU.
    assert torch.cuda.mem_get_info()[0] > 18 * 2**30, 'GPU has less than 18 GiB free'
    random.seed(20261214)
    torch.manual_seed(20261214)
    torch.set_num_threads(4)
    out = a.root / 'runs' / a.name
    out.mkdir(parents=True, exist_ok=False)
    start = time.perf_counter()

    def record(kind, **info):
        item = {'kind': kind, 'elapsed_seconds': time.perf_counter() - start, **info}
        with (out / 'metrics.jsonl').open('a') as f:
            f.write(json.dumps(item) + '\n')
            f.flush()
            os.fsync(f.fileno())
        print(json.dumps(item), flush=True)

    model = load_model(a.root / 'models/Qwen3.5-0.8B')
    targets = [n for n, module in model.named_modules()
               if n.startswith('model.layers.') and isinstance(module, torch.nn.Linear)]
    model = get_peft_model(model, LoraConfig(
        r=16, lora_alpha=32, lora_dropout=0.05, target_modules=targets,
        bias='none', task_type='CAUSAL_LM'))
    trainable = [p for p in model.parameters() if p.requires_grad]
    assert sum(p.numel() for p in trainable) == 10822656
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant': False})
    valid = json.loads((a.root / 'data/validation.json').read_text())
    if a.smoke_steps:
        valid = valid[:32]
    # Compare both loss values and adapter gradients using a padded, mixed-length batch.
    model.eval()
    sample = [valid[0], max(valid[:16], key=lambda r: len(r['tokens']))]
    sparse, n = title_loss(model, sample)
    dense, m = title_loss(model, sample, dense=True)
    error = abs((sparse / n - dense / m).item())
    assert n == m and error < 0.01, error
    sparse.backward()
    sparse_grads = [p.grad.detach().clone() for p in trainable]
    model.zero_grad(set_to_none=True)
    dense.backward()
    delta = sum((p.grad.float() - g.float()).square().sum().item()
                for p, g in zip(trainable, sparse_grads))
    scale = sum(g.float().square().sum().item() for g in sparse_grads)
    grad_relative_error = math.sqrt(delta / max(scale, 1e-20))
    assert grad_relative_error < 0.02, grad_relative_error
    model.zero_grad(set_to_none=True)
    del sparse, dense, sparse_grads
    torch.cuda.empty_cache()
    record('loss_check', loss_error=error, gradient_relative_error=grad_relative_error,
           trainable_parameters=sum(p.numel() for p in trainable))
    (out / 'run.json').write_text(json.dumps({
        'args': {k: str(v) if isinstance(v, Path) else v for k, v in vars(a).items()},
        'source_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'split_sha256': hashlib.sha256((a.root / 'data/split.json').read_bytes()).hexdigest(),
        'data_manifest': json.loads((a.root / 'data/tokenized/manifest.json').read_text()),
        'torch': torch.__version__, 'cuda': torch.version.cuda,
        'gpu': torch.cuda.get_device_name(), 'lora': {'rank': 16, 'alpha': 32, 'dropout': 0.05},
        'base_revision': '2fc06364715b967f1860aea9cf38778875588b17',
        'initialization': 'original base weights; fresh adapter, not resumed from MLX pilot',
    }, indent=2) + '\n')
    optimizer = torch.optim.AdamW(trainable, lr=1e-4, weight_decay=0.01)
    per_epoch = math.ceil(math.ceil(12800 / a.batch) / a.accumulation)
    total_steps = a.smoke_steps or a.epochs * per_epoch
    warmup = max(1, min(40, total_steps // 20))
    best, stale, step = float('inf'), 0, 0
    start_epoch, start_cursor = 0, 0
    if a.resume_from:
        prior = json.loads((a.resume_from / 'run.json').read_text())
        for key in ('epochs', 'batch', 'accumulation'):
            assert prior['args'][key] == getattr(a, key), (key, prior['args'][key], getattr(a, key))
        weights = load_file(a.resume_from / 'latest/adapter_model.safetensors')
        mapped = {k.replace('.lora_A.weight', '.lora_A.default.weight').replace('.lora_B.weight', '.lora_B.default.weight'): v for k, v in weights.items()}
        assert set(mapped) == {n for n, p in model.named_parameters() if p.requires_grad}
        assert all(torch.isfinite(v).all() for v in mapped.values())
        status = model.load_state_dict(mapped, strict=False)
        assert not status.unexpected_keys
        recovery = torch.load(a.resume_from / 'resume.pt', map_location='cpu', weights_only=True)
        optimizer.load_state_dict(recovery['optimizer'])
        step = recovery['step']
        start_epoch = step // per_epoch
        start_cursor = recovery['next_batch'] if step % per_epoch else 0
        torch.set_rng_state(recovery['torch_rng'])
        torch.cuda.set_rng_state_all(recovery['cuda_rng'])
        random.setstate(recovery['python_rng'])
        record('resume', step=step, epoch=start_epoch, next_batch=start_cursor,
               source=str(a.resume_from))
    resumed_step = step

    def checkpoint(epoch, batch_cursor, final=False):
        nonlocal best, stale
        t = time.perf_counter()
        value = validate(model, valid, a.batch)
        assert math.isfinite(value)
        if a.resume_from and step == resumed_step:
            previous_best = json.loads((a.resume_from / 'best.json').read_text())
            if previous_best['step'] == step:
                assert abs(value - previous_best['validation_loss']) < 0.02, (value, previous_best)
        record('validation', step=step, epoch=epoch, loss=value,
               seconds=time.perf_counter() - t)
        durable = out / f'checkpoint-{step:06d}'
        durable.mkdir(exist_ok=False)
        model.save_pretrained(durable)
        model.save_pretrained(out / 'latest')
        # Save optimizer and RNG state for recovery without losing training progress.
        temporary = out / 'resume.pt.partial'
        torch.save({'step': step, 'epoch': epoch, 'next_batch': batch_cursor,
                    'optimizer': optimizer.state_dict(), 'torch_rng': torch.get_rng_state(),
                    'cuda_rng': torch.cuda.get_rng_state_all(), 'python_rng': random.getstate()}, temporary)
        temporary.replace(out / 'resume.pt')
        import shutil
        shutil.copyfile(out / 'resume.pt', durable / 'resume.pt')
        for file in durable.iterdir():
            if file.is_file():
                with file.open('rb') as handle:
                    os.fsync(handle.fileno())
        (durable / 'complete.json').write_text(json.dumps({'step': step, 'epoch': epoch, 'validation_loss': value}))
        with (durable / 'complete.json').open('rb') as handle:
            os.fsync(handle.fileno())
        directory_fd = os.open(durable, os.O_RDONLY)
        os.fsync(directory_fd)
        os.close(directory_fd)
        if value < best:
            best, stale = value, 0
            model.save_pretrained(out / 'best')
            (out / 'best.json').write_text(json.dumps({'step': step, 'epoch': epoch, 'validation_loss': value}, indent=2))
        else:
            stale += 1
        model.train()
        return stale >= a.patience and epoch >= 1

    checkpoint(step / per_epoch, start_cursor)
    stop = False
    for epoch in range(start_epoch, a.epochs):
        rows = json.loads((a.root / f'data/tokenized/train-epoch-{epoch + 1}.json').read_text())
        assert len(rows) == 12800 and len({r['artwork'] for r in rows}) == 800
        micro = batches(rows, a.batch, seed=20261214 + epoch)
        begin = start_cursor if epoch == start_epoch else 0
        for cursor in range(begin, len(micro), a.accumulation):
            t = time.perf_counter()
            window = micro[cursor:cursor + a.accumulation]
            token_count = sum(len(r['tokens']) - r['offset'] for b in window for r in b)
            lr = 1e-4 * min(1.0, (step + 1) / warmup)
            if step >= warmup:
                lr = 1e-5 + 0.5 * 9e-5 * (1 + math.cos(math.pi * (step - warmup) / max(1, total_steps - warmup)))
            for group in optimizer.param_groups:
                group['lr'] = lr
            optimizer.zero_grad(set_to_none=True)
            loss_sum = 0.0
            for batch in window:
                loss, _ = title_loss(model, batch)
                (loss / token_count).backward()
                loss_sum += loss.detach().item()
            norm = torch.nn.utils.clip_grad_norm_(trainable, 1.0, error_if_nonfinite=True)
            optimizer.step()
            torch.cuda.synchronize()
            step += 1
            record('train', step=step, epoch=epoch + (cursor + len(window)) / len(micro),
                   loss=loss_sum / token_count, learning_rate=lr, gradient_norm=float(norm),
                   seconds=time.perf_counter() - t,
                   examples=sum(len(b) for b in window), tokens=token_count,
                   peak_gpu_gb=torch.cuda.max_memory_allocated() / 1e9)
            last = step >= total_steps
            if step % a.eval_every == 0 or last:
                stop = checkpoint(epoch + (cursor + len(window)) / len(micro), cursor + len(window), last)
            if stop or last:
                stop = True
                break
        if stop:
            break
    (out / 'complete.json').write_text(json.dumps({'steps': step, 'resumed_step': resumed_step, 'best_validation_loss': best,
                                                  'elapsed_seconds': time.perf_counter() - start}, indent=2))
    record('complete', steps=step, best_validation_loss=best)


if __name__ == '__main__':
    main()
