# Freshness model

`freshness.onnx` is [hafeezaismail/fruit-freshness-convnext](https://huggingface.co/hafeezaismail/fruit-freshness-convnext)
(ConvNeXt-Tiny, Apache-2.0), converted to ONNX with 8-bit weights by `scripts/export_onnx.py`.
`freshness.json` holds its labels and image settings.

It knows 8 fruits (apple, banana, grape, guava, jujube, orange, pomegranate, strawberry), each fresh or rotten.
In the API it is a second opinion next to Gemini vision, and the fallback when every online AI service is down.
It runs on CPU with `onnxruntime`; no PyTorch is needed. Set `ONNX_MODEL_PATH=off` to disable it.

# Detector (built-in multi-item fallback, runs on our server)

`detector.onnx` is [kenantabak/yolo26s-retail-produce-detection-22class-tr](https://huggingface.co/kenantabak/yolo26s-retail-produce-detection-22class-tr)
(YOLO26s, 22 fruit/vegetable classes, licence CC-BY-4.0 on its model card), used as published (ONNX).
It finds each item when Gemini and the secondary model are unavailable; the freshness model then rates every item.
It does not know tomato, mango, carrot, spinach or guava, and it was trained with Ultralytics, whose software is AGPL-3.0:
check the licence before using this fallback in a commercial product. Set `DETECTOR_MODEL_PATH=off` to disable it.
