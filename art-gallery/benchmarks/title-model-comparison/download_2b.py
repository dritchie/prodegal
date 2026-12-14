from pathlib import Path
import json,urllib.request
root=Path('/private/tmp/prodegal-qwen35-2');(root/'onnx').mkdir(parents=True,exist_ok=True)
m=json.load(open('art-gallery/dist/title-model-comparison/models.json'))['qwen35-2'];base=f"https://huggingface.co/{m['id']}/resolve/{m['revision']}/"
for f in ['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/embed_tokens_q4.onnx','onnx/embed_tokens_q4.onnx_data','onnx/decoder_model_merged_q4.onnx','onnx/decoder_model_merged_q4.onnx_data']:
 print(f,flush=True);urllib.request.urlretrieve(base+f,root/f)
print('Language-only files downloaded.',flush=True)
(root/'ready.json').write_text(json.dumps({'revision':m['revision']}))
