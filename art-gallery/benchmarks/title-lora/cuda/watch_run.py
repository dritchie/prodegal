"""Monitor this project's process under the explicitly requested 200 W cap."""
import argparse
import json
import os
import signal
import subprocess
import time
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--name', required=True)
p.add_argument('command', nargs=argparse.REMAINDER)
a = p.parse_args()
command = a.command[1:] if a.command and a.command[0] == '--' else a.command
assert command
root = Path.home() / 'prodegal'


def sample():
    result = subprocess.check_output([
        'nvidia-smi', '--id=0',
        '--query-gpu=temperature.gpu,power.draw,power.limit,memory.used,utilization.gpu',
        '--format=csv,noheader,nounits'], timeout=10, text=True)
    values = [float(v.strip()) for v in result.strip().split(',')]
    record = dict(zip(('temperature_c', 'power_w', 'power_limit_w', 'memory_mib', 'utilization_pct'), values))
    record['unix_time'] = time.time()
    record['boot_id'] = Path('/proc/sys/kernel/random/boot_id').read_text().strip()
    return record


first = sample()
assert first['power_limit_w'] <= 205, '200 W cap must be set before this retry'
assert first['temperature_c'] < 75, 'GPU must cool before retry'
with (root / 'logs' / f'{a.name}.log').open('x') as output, (root / 'logs' / f'{a.name}-telemetry.jsonl').open('x') as telemetry:
    process = subprocess.Popen(command, stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
    reason = None
    errors = 0
    try:
        while process.poll() is None:
            try:
                record = sample()
                errors = 0
                if record['temperature_c'] >= 80:
                    reason = 'GPU temperature reached 80 C'
                if record['power_limit_w'] > 205:
                    reason = 'GPU power cap is no longer active'
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                errors += 1
                record = {'unix_time': time.time(), 'monitor_error': str(error)}
                if errors >= 3:
                    reason = 'GPU monitoring failed three times'
            telemetry.write(json.dumps(record) + '\n')
            telemetry.flush()
            os.fsync(telemetry.fileno())
            if reason:
                break
            time.sleep(2)
    finally:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGTERM)
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait()
    result = {'exit_code': process.returncode, 'stop_reason': reason, 'unix_time': time.time()}
    (root / 'logs' / f'{a.name}-exit.json').write_text(json.dumps(result, indent=2) + '\n')
    raise SystemExit(process.returncode if not reason else 2)
