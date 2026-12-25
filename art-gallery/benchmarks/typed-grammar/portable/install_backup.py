"""Schedule local backups on login, on failure and every 15 minutes."""
from pathlib import Path
import sys, os, subprocess, plistlib
here=Path(__file__).resolve().parent
state=here/'state'
state.mkdir(exist_ok=True)
name='org.prodegal.research-backup'
job=['backup']
if len(sys.argv)>1:
    import re
    if len(sys.argv)!=3 or not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9._-]*',sys.argv[1]):raise SystemExit('Use SSH alias and remote work directory')
    name+='.'+sys.argv[1]
    job=[sys.executable,'-u',str(here/'mirror.py'),*sys.argv[1:]]
path=Path.home()/'Library/LaunchAgents'/(name+'.plist')
path.parent.mkdir(exist_ok=True)
domain='gui/'+str(os.getuid())
config=dict(Label=name,ProgramArguments=[sys.executable,'-u',str(here/'watch.py'),*job],
            WorkingDirectory=str(here),StartInterval=900,RunAtLoad=True,ThrottleInterval=60,
            KeepAlive=dict(SuccessfulExit=False),StandardOutPath=str(state/(('backup' if job==['backup'] else sys.argv[1])+'.log')),
            StandardErrorPath=str(state/(('backup' if job==['backup'] else sys.argv[1])+'.log')))
if path.exists() and plistlib.loads(path.read_bytes())!=config:raise SystemExit('Existing agent differs. Inspect '+str(path))
path.write_bytes(plistlib.dumps(config))
if subprocess.run(['launchctl','print',domain+'/'+name],capture_output=True).returncode:
    subprocess.run(['launchctl','bootstrap',domain,str(path)],check=True)
