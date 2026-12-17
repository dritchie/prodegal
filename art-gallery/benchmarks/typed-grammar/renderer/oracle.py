"""Tests opt in to the independent JS renderer. Production requests cannot render via Node."""

import base64
import subprocess
from pathlib import Path

import torch

from renderer import N, Renderer


class Oracle(Renderer):
    def _start(self):
        self.worker = subprocess.Popen(
            ["node", Path(__file__).with_name("bridge.mjs"), "--oracle"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    def reference(self, graph):
        data = bytearray(base64.b64decode(self.request("render", [graph])))
        return torch.frombuffer(data, dtype=torch.uint8).reshape(N, N, 4)[..., :3]
