"""Split the pinned monolithic ONNX file; verify every tensor byte is unchanged."""
from pathlib import Path
import onnx,hashlib,json
root=Path('/private/tmp/prodegal-qwen17/onnx')
m=onnx.load(root/'original.onnx')
def hashes(model):
 return {t.name:(list(t.dims),t.data_type,hashlib.sha256(t.raw_data).hexdigest(),list(t.int64_data),list(t.float_data),list(t.int32_data)) for t in model.graph.initializer}
before=hashes(m)
onnx.save_model(m,str(root/'model_q4f16.onnx'),save_as_external_data=True,all_tensors_to_one_file=True,location='model_q4f16.onnx_data',size_threshold=1024,convert_attribute=False)
loaded=onnx.load(root/'model_q4f16.onnx')
# Reloading restores raw tensor data and clears external metadata.
after=hashes(loaded)
assert before==after,'Tensor data changed'
report={'sourceRevision':'3231b522c6e703b2f9b3cd8ea27426a1289a02f2','sourceSha256':hashlib.sha256((root/'original.onnx').read_bytes()).hexdigest(),'initializerCount':len(before),'allTensorValuesAndDimensionsIdenticalAfterReload':True,'graphNodesIdentical':[n.SerializeToString() for n in m.graph.node]==[n.SerializeToString() for n in loaded.graph.node],'packaging':'Same graph and tensor weights, split into ONNX graph + external data to avoid browser session allocation failure.'}
Path('art-gallery/dist/title-text-comparison/repackaging.json').write_text(json.dumps(report,indent=2))
print(report)
