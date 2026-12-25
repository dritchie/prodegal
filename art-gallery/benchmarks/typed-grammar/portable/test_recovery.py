import json,sys,os,tempfile,unittest,zipfile
from unittest.mock import patch
from pathlib import Path
import mirror,backup

class TestRecovery(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            remote=root/'remote'
            local=root/'local'
            test=remote/'training/e1/latest.pt'
            test.parent.mkdir(parents=True)
            test.write_bytes(os.urandom(5000))
            ssh=root/'ssh'
            ssh.write_text('#!/bin/bash\nexec bash -c "${!#}"\n')
            ssh.chmod(0o700)
            with patch.dict(os.environ,PATH=str(root)+':'+os.environ['PATH']):
                mirror.sync('machine',str(remote),local)
                mirror.sync('machine',str(remote),local)
                key='training/e1/latest.pt'
                self.assertEqual(test.read_bytes(),(local/key).read_bytes())
                with patch.multiple(backup,state=root/'state',root=local,sources=lambda:[local/key]):
                    dest=root/'drive'
                    backup.backup(dest)
                    old=test.read_bytes()
                    test.write_bytes(os.urandom(4000))
                    mirror.sync('machine',str(remote),local)
                    backup.backup(dest)
                    for i,snap in enumerate(sorted((dest/'snapshots').glob('*'))):
                        target=root/str(i)
                        backup.restore(snap,target,'')
                        self.assertEqual((target/key).read_bytes(),test.read_bytes() if i else old)
                    self.assertEqual(i,1)
                    with self.assertRaises(FileExistsError):backup.restore(snap,target,'')
                    for pack in (dest/'packs').glob('*.zip'):pack.write_bytes(b'corrupt')
                    with self.assertRaises(zipfile.BadZipFile):backup.restore(snap,None,'')
if __name__=='__main__':unittest.main()
