"""Exercise the queue without touching real labels or contacting Endymion."""
import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import grammar_keepers as g

class TestReview(unittest.TestCase):
    def test_room_and_ballot(self):
        rows=[dict(id=2*i,sha=str(i)) for i in range(200)]
        with tempfile.TemporaryDirectory() as root, patch.multiple(g,create=True,
                votes=Path(root)/'votes.json',book=dict(items=rows),
                ballot=dict(viewed=[],keepers=[],paused=False)):
            self.assertEqual(g.room(),0)
            poll=dict(study=g.study,offset=200,restore=True)
            self.assertEqual(g.sync(poll)['saved']['viewed'],[])
            self.assertEqual(g.room(),0)
            vote=dict(poll,votes=dict(viewed=[4],keepers=[4]),paused=False)
            g.sync(vote)
            self.assertEqual(g.room(),1)
            rows.append(dict(id=405,sha='a'))
            self.assertEqual(g.room(),0)
            self.assertEqual(g.sync(poll)['items'],rows[-1:])
            g.sync(dict(poll,votes=dict(viewed=[4,405],keepers=[4]),paused=True))
            self.assertEqual(g.room(),0)
            saved=json.loads(g.votes.read_text())
            self.assertEqual(saved['hashes'],['2','a'])
            self.assertEqual(saved['keepers'],[4])
            with self.assertRaises(ValueError):g.sync(vote)
            with self.assertRaises(ValueError):g.sync(dict(vote,study='epoch10-keepers-v1'))
            with self.assertRaises(ValueError):g.sync(dict(vote,votes=dict(viewed=[4,405],keepers=[3])))

if __name__=='__main__':unittest.main()
