"""Operation grouping shared by training trends and corpus comparisons."""
def family(k):
    parts=k.split('/')
    if parts[0]=='hybrid':return 'hybrid'
    if parts[-1] in ('vector','scalar') and len(parts)>1:parts.pop()
    return parts[-1]


from collections import Counter

def grouped_rates(rows):
    counts=Counter(key for r in rows for key in {family(k) for k in r['ops']})
    return {k:v/len(rows) for k,v in counts.items()}
