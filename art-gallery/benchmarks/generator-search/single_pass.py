"""Regenerate only the draws changed by removing parallel parameter variants."""
from tune import *
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):
  assert i in (226,227)
  tests[i]=('Single-pass hatching'+(' · replication' if i==227 else ''),'singlePass',True)
  sweep(i,i-71)
