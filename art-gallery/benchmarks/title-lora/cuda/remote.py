"""Run a command on endymion through Brown's actual interactive-login route.

Establish the gateway master first:
ssh -M -S /private/tmp/prodegal-brown-control -o ControlPersist=3600 -N dritchi1@ssh.cs.brown.edu

No SSH keys are copied, no agent forwarding is enabled, and host-key checks
remain active. astros has the existing key for dritchie@endymion.
"""
import argparse
import shlex
import subprocess

p = argparse.ArgumentParser()
p.add_argument('command')
p.add_argument('--host',choices=['endymion','kalachakra','aerlevsedi','taranoke'],default='endymion')
p.add_argument('--control', default='/private/tmp/prodegal-brown-control')
a = p.parse_args()
endymion = shlex.join(['ssh', '-o', 'BatchMode=yes', 'dritchie@'+a.host, a.command])
astros = shlex.join(['ssh', '-o', 'BatchMode=yes', 'astros', endymion])
raise SystemExit(subprocess.call(['ssh', '-S', a.control, 'dritchi1@ssh.cs.brown.edu', astros]))
