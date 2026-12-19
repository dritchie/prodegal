"""Shared run and evaluation batch locations for the online studies."""
import sys
from pathlib import Path

runs = [None, 'online01b.lAMJKT', 'online02.XZU9G6', 'online03.O8aMEy', 'online04.OaGKxq', 'online05.ctIE3U', 'online06.vw74MP','online07.khXMg4','online08.61No6M','online09.UdjOS8','online10.owkqMj','online11.rZTD7O','online12.tips125']
number = next((i for i,flag in enumerate(['--second','--third','--fourth','--fifth','--sixth','--seventh','--eighth','--ninth','--tenth','--eleventh','--twelfth'],2) if flag in sys.argv),1)
second = number >= 2
rid = f'{number:02}'
d = Path(f'online/round{number}')
run = d / runs[number]
out = Path('../../../../dist/graph-training/rloo') / ('online-'+rid)
start = 275+250*(number-7) if number>=7 else 0 if number == 1 else 25 + 50*(number-2)
end = start+250 if number>=7 else 25 + 50*(number-1)
