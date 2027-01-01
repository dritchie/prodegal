"""Exercise the queue and label store without touching the live gallery."""
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
import atelier_review as review

class StudyTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        data = Path(folder.name)
        (data/'study.json').write_text('{"firstKey":600000,"revision":1740,"study":"fixture"}')
        state = patch.multiple(review, DATA=data, local=threading.local(), wake=threading.Event(), phase='Test')
        state.start()
        self.addCleanup(state.stop)
        review.setup()
        self.addCleanup(review.db().close)

    def wait(self,n):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            s=review.snapshot()
            if s['total']==n and s['phase']=='Full':
                self.assertEqual(s['buffered'],500)
                return
            time.sleep(.03)
        self.fail(review.snapshot())

    def test_stream(self):
        def fake(i):
            if i==0:time.sleep(.05)
            return str(i)
        with patch.object(review,'render',fake):
            t=threading.Thread(target=review.generate,daemon=True)
            t.start()
            try:
                self.wait(500)
                review.update(dict(reached=149))
                self.wait(649)
                self.assertEqual(review.snapshot(export=True)['labels'],[])
                review.update(dict(id=50,vote=1))
                review.update(dict(id=80,vote=-1))
                review.update(dict(id=90,vote=-1))
                review.update(dict(id=90,vote=0))
                review.update(dict(reached=30))
                review.db().close()
                del review.local.con
                rows=review.snapshot(export=True)['labels']
                self.assertEqual([(r['id'],r['label'],r['source']) for r in rows],[(50,'like',49),(80,'dislike',79)])
                self.assertEqual(review.snapshot()['reached'],149)
                self.assertRaises(ValueError,review.update,dict(id=700,vote=-1))
                review.update(dict(paused=True))
                review.update(dict(reached=200))
                time.sleep(.15)
                self.assertEqual(review.snapshot()['total'],649)
                review.update(dict(paused=False))
                self.wait(700)
            finally:
                (review.DATA/'STOP').touch()
                review.wake.set()
                t.join(3)
                self.assertFalse(t.is_alive())

if __name__=='__main__': unittest.main()
