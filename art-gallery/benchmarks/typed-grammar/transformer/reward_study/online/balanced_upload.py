import subprocess as s,glob,os
remote=['python3','../../../../title-lora/cuda/remote.py','--host','aerlevsedi']
root='~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced'
existing=set(s.check_output(remote+['mkdir -p '+root+'; cd '+root+'; find . -name "*.zip" -print']).decode().splitlines())
files=sorted(f for f in glob.glob('grammar*/[0-9][0-9][0-9].zip') if f.split('/')[0] in ['grammar_bench','grammar_active','grammar_active2','grammar_active3'])
assert len(files)==108
for i in range(0,108,9):
 group=[f for f in files[i:i+9] if './'+f not in existing]
 if not group:continue
 print(i,flush=True)
 with s.Popen(['tar','-cf','-',*group],stdout=s.PIPE,env=dict(os.environ,COPYFILE_DISABLE='1')) as p:
  s.run(remote+['cd '+root+' && mkdir -p tmp && tar xf - -C tmp && for f in tmp/*/*.zip;do mkdir -p "$(dirname "${f#tmp/}")"; mv "$f" "${f#tmp/}";done'],stdin=p.stdout,check=True)
  assert p.wait()==0
