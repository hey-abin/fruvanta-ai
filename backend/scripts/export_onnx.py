"""One-time: turn the Hugging Face freshness model into a small ONNX file the API can run on CPU.

    python3.12 -m venv /tmp/conv && /tmp/conv/bin/pip install torch transformers onnx onnxruntime onnxscript pillow
    /tmp/conv/bin/python scripts/export_onnx.py            # writes models/freshness.onnx + models/freshness.json

The API itself only needs `onnxruntime` (no PyTorch), so it fits a small server.
Model: https://huggingface.co/hafeezaismail/fruit-freshness-convnext (Apache-2.0).
"""
import json
import os
import sys
from pathlib import Path

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoImageProcessor, AutoModelForImageClassification

MODEL_ID = os.getenv("HF_MODEL_ID") or "hafeezaismail/fruit-freshness-convnext"
OUT = Path(__file__).resolve().parent.parent / "models"
OUT.mkdir(exist_ok=True)
token = os.getenv("HF_TOKEN") or None

model = AutoModelForImageClassification.from_pretrained(MODEL_ID, token=token).eval()
proc = AutoImageProcessor.from_pretrained(MODEL_ID, token=token)


class Probs(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, pixel_values):
        return torch.softmax(self.m(pixel_values=pixel_values).logits, -1)


fp32 = OUT / "freshness.fp32.onnx"
torch.onnx.export(
    Probs(model), torch.randn(1, 3, 224, 224), str(fp32),
    input_names=["pixel_values"], output_names=["probs"],
    dynamic_axes={"pixel_values": {0: "batch"}, "probs": {0: "batch"}}, opset_version=17, dynamo=False,
)
final = OUT / "freshness.onnx"
if "--fp32" in sys.argv:
    fp32.replace(final)
else:
    quantize_dynamic(str(fp32), str(final), weight_type=QuantType.QUInt8)
    fp32.unlink()

size = proc.size.get("shortest_edge", 224)
meta = {
    "source": f"https://huggingface.co/{MODEL_ID}",
    "license": "apache-2.0",
    "labels": [model.config.id2label[i] for i in range(len(model.config.id2label))],
    "size": size,
    "crop_pct": getattr(proc, "crop_pct", 0.875),
    "mean": proc.image_mean,
    "std": proc.image_std,
}
(OUT / "freshness.json").write_text(json.dumps(meta, indent=2))
print("wrote", final, f"{final.stat().st_size / 1e6:.1f} MB")
