"""Native size visibility in the two zero-curve cases and their variants."""
from importlib.util import spec_from_file_location,module_from_spec
from statistics import median
spec=spec_from_file_location('support','penumbra-sparse.py')
support=module_from_spec(spec)
spec.loader.exec_module(support)
def areas(folder):
    return [support.area(support.r/folder/f'{i:02}.json') for i in range(64)]
before,after=map(areas,('firstlinesOld','firstlinesNew'))
assert before[32:]==after[32:]
assert max(before[:32])==0 and min(after[:32])>0
print('Earlier files',before[:2],'recovered files',after[:2])
for group in (after[:32],after[:32:2],after[1:32:2]):
    print(len(group),min(group),median(group),max(group))
