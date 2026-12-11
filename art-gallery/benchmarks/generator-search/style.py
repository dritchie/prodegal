from quality import *
from pathlib import Path
import subprocess
here=Path(__file__).parent
def rule(until,**patch):return dict(until=until,patch=patch)
flow=[rule(.25,marks='hatch'),rule(.5,marks='contours')]
def run(i,name,**policy):
 make(i,84,name,samplerVersion=9,stylePolicy=policy,styleDelta=True)
 evaluate(i)
def evaluate(i,prepared=False):
 p=root/'iterations'/str(i)
 (p/'style-study').touch()
 subprocess.run([sys.executable,here/'run.py',p/'config.json',p,'0','512',*(['--prepared'] if prepared else [])],check=True)
 subprocess.run(['node',here/'graph_diversity.mjs',str(i)],check=True)
 subprocess.run([sys.executable,here/'diversity.py',str(i)],check=True)
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):
  if i==85:run(i,'Redistribute flow to hatching and contours',flow=flow)
  elif i==86:run(i,'Curl texture fields',texture=[rule(1,deformation='curl')])
  elif i==87:
   make(i,85,'Wider, brighter contours and hatching',boldInk=True)
   subprocess.run(['node',here/'ink.mjs'],check=True)
   evaluate(i,prepared=True)
  elif i==88:run(i,'Etch textures',texture=[rule(.5,appearance='graphic',marks='contours'),rule(1,appearance='graphic',marks='hatch')])
  elif i==89:run(i,'Ridge and terrace relief',relief=[rule(.5,rewrite='ridge'),rule(1,tonality='terraced')])
  elif i==90:run(i,'Twist or displace soft texture',texture=[rule(.5,deformation='twist'),rule(1,deformation='displace')])
  elif i==95:run(i,'Bend relief with fine contour accents',relief=[rule(.5,deformation='bend',accent='contours')])
  elif i==96:run(i,'Hatch tonal graphics and atmospheric fields',tone=[rule(1,marks='hatch')],atmosphere=[rule(1,appearance='graphic',marks='hatch',deformation='twist')])
  elif i in (93,94,99,100):evaluate(i)
  else:raise ValueError(i)
