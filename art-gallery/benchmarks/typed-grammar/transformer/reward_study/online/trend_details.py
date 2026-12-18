"""Optional gallery-size replays of the twelve highest and lowest draws."""
from trends import pool,target,dest,base
from review_pixels import prepare_details
rows=pool(target)
names=[r['name'] for r in rows[:12]+rows[-12:]]
prepare_details(base/f'blind{target}',dest,[dict(files=names)],[dict(images=names)],blind=True)
