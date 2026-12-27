"""FP32 control. Load the same weights and omit the hardcoded BF16 cast."""
from grammar_variance_trace import *
import inspect,textwrap
def enable_fp32():
    src=textwrap.dedent(inspect.getsource(Network.hidden))
    cast='if x.is_cuda:x=x.bfloat16()'
    assert src.count(cast)==1
    scope={}
    exec(src.replace(cast,''),Network.hidden.__globals__,scope)
    Network.hidden=scope['hidden']
    torch.set_float32_matmul_precision('highest')
if __name__=='__main__':
    enable_fp32()
    import grammar_reuse
    grammar_reuse.run('trials_fp',False)
