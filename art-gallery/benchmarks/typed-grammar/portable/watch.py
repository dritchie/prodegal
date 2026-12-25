"""Retry failed jobs with bounded backoff. SIGINT/TERM terminate the supervisor."""
import sys,subprocess,time,datetime,signal
from pathlib import Path
def stop(sig,frame):
    if proc and proc.poll() is None:proc.terminate()
    sys.exit(128+sig)
proc=None
if __name__=='__main__':
    signal.signal(signal.SIGTERM,stop)
    job=sys.argv[1:]
    if job==['backup']:job=[sys.executable,'-u',str(Path(__file__).with_name('backup.py'))]
    delay=10
    while True:
        start=time.monotonic()
        print(datetime.datetime.now().isoformat(),'Starting',job[0],flush=True)
        proc=subprocess.Popen(job)
        code=proc.wait()
        if code==0:break
        if time.monotonic()-start>600:delay=10
        print('Failure',code,'retry in',delay,'seconds',flush=True)
        time.sleep(delay)
        delay=min(delay*2,300)
