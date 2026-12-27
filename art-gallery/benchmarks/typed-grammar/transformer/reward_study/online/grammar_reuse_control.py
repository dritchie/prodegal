from grammar_reuse_fp import enable_fp32
import grammar_reuse as r
r.run('clean_bf')
enable_fp32()
r.run('clean_fp',False)
