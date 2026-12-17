from overnight import decision

base=dict(reward=0.,artclip=50.,distance=.07,spread=.04,near=.02,flat=.05,success=1.)
early=dict(reward=.0,artclip=50.,distance=.07,rendered=128,waste=.005,elapsed=15.)
late=dict(early,reward=.03,artclip=50.4)
history=[early]*100+[late]*100
assert not decision(history,base,base,dict(base,reward=.04))['reasons']
assert decision([early]*200,base,base,base)['reasons']
for changes in [dict(near=.1),dict(flat=.16),dict(success=.90),dict(spread=.02),
                dict(reward=-.2),dict(artclip=47.)]:
    assert decision(history,base,base,dict(base,**changes))['reasons']
for changes in [dict(waste=.09),dict(rendered=119),dict(distance=.045),dict(reward=-.04)]:
    assert decision([early]*100+[dict(late,**changes)]*100,base,base,base)['reasons']
print('Overnight decision checks passed')
