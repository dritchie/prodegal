import json,sys,os,tempfile,unittest,zipfile
from unittest.mock import patch
from pathlib import Path
import mirror,backup

class TestRecovery(unittest.TestCase):
    def test_selection(self):
        for name in ['votes.json','ballot5000.json','manifest.json','config.yaml','run.json',
                     'split.npz','head.npz','best.pt','adapter.safetensors','model.onnx',
                     'part-0042.jsonl.gz','train.bin','labels.csv','dataset.zip','graphs.json']:
            self.assertTrue(backup.research_file(backup.study/name,set()),name)
        for name in ['12.webp','12.png','features-100.npz','grammar_active/000.zip',
                     'grammar_bench/000.npz','gpu-source.tar.gz','part-1.request']:
            self.assertFalse(backup.research_file(backup.study/name,set()),name)
        with tempfile.TemporaryDirectory() as tmp:
            script=Path(tmp)/'experiment.py'
            script.write_bytes(b'abc')
            committed={backup.hashlib.sha1(b'blob 3\0abc').hexdigest()}
            self.assertFalse(backup.research_file(script,committed))
            script.write_bytes(b'new')
            self.assertTrue(backup.research_file(script,committed))

    def test_legacy_pack(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            dest=root/'drive'
            state=root/'state'
            a=root/'a'
            a.write_text('current')
            with patch.multiple(backup,state=state,root=root,sources=lambda:[a]):
                backup.backup(dest)
                pack,=(dest/'packs').iterdir()
                legacy=pack.rename(pack.with_name(pack.name.replace('-clean','')))
                with zipfile.ZipFile(legacy,'a') as z:z.writestr('obsolete','old')
                cache,=state.glob('*.single.json')
                index=cache.read_text().replace(pack.name,legacy.name)
                cache.rename(state/cache.name.replace('.single','')).write_text(index)
                snap,=backup.completed(dest)
                snap.rename(snap.with_suffix('')).write_text(index)
                backup.backup(dest)
                self.assertFalse(legacy.exists())
                snap,=(dest/'snapshots').iterdir()
                backup.restore(snap,None,'')
                pack,=(dest/'packs').iterdir()
                with zipfile.ZipFile(pack) as z:self.assertEqual(z.namelist(),['a'])

    def test_shared_pack(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            dest=root/'drive'
            a,b,c=[root/n for n in 'abc']
            for p in (a,b,c):p.write_text(p.name)
            with patch.multiple(backup,state=root/'state',root=root,sources=lambda:[a,b,c]):
                backup.backup(dest)
                a.write_text('new')
                b.unlink()
                backup.backup(dest)
                snap,=(dest/'snapshots').iterdir()
                backup.restore(snap,None,'')
                members=[]
                for pack in (dest/'packs').iterdir():
                    with zipfile.ZipFile(pack) as z:
                        members.extend((n,z.read(n)) for n in z.namelist())
                self.assertCountEqual(members,[('a',b'new'),('c',b'c')])
                a.unlink()
                backup.backup(dest)
                snap,=(dest/'snapshots').iterdir()
                backup.restore(snap,root/'out','')
                self.assertEqual(list((root/'out').iterdir()),[root/'out/c'])

    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            remote=root/'remote'
            local=root/'local'
            key='scratch/keeper12088/mmd9/latest.pt'
            test=remote/key
            test.parent.mkdir(parents=True)
            test.write_bytes(os.urandom(5000))
            for name in ['training/e1/latest.pt','scratch/new/run/.backup-latest',
                         'scratch/new/run/latest.pt','scratch/unmarked/run/latest.pt',
                         'scratch/keeper12088/mmd9/policy-6250.pt','scratch/new/run/latest.tmp']:
                f=remote/name
                f.parent.mkdir(parents=True,exist_ok=True)
                f.write_bytes(b'fixture')
            ssh=root/'ssh'
            ssh.write_text('#!/bin/bash\nexec bash -c "${!#}"\n')
            ssh.chmod(0o700)
            with patch.dict(os.environ,PATH=str(root)+':'+os.environ['PATH']):
                mirror.sync('machine',str(remote),local)
                mirror.sync('machine',str(remote),local)
                self.assertEqual({p.relative_to(local) for p in local.rglob('*') if p.is_file()},
                                 {Path(key),Path('training/e1/latest.pt'),Path('scratch/new/run/latest.pt')})
                self.assertEqual(test.read_bytes(),(local/key).read_bytes())
                with patch.multiple(backup,state=root/'state',root=local,sources=lambda:[local/key]):
                    dest=root/'drive'
                    backup.backup(dest)
                    old=test.read_bytes()
                    test.write_bytes(os.urandom(4000))
                    mirror.sync('machine',str(remote),local)
                    previous,=backup.completed(dest)
                    with patch.object(backup,'check_pack',side_effect=IOError):
                        with self.assertRaises(IOError):backup.backup(dest)
                    backup.restore(previous,root/'old','')
                    self.assertEqual((root/'old'/key).read_bytes(),old)
                    backup.backup(dest)
                    backup.backup(dest)
                    snap,=(dest/'snapshots').iterdir()
                    self.assertNotEqual(previous,snap)
                    self.assertEqual(len(list((dest/'packs').iterdir())),1)
                    target=root/'new'
                    backup.restore(snap,target,'')
                    self.assertEqual((target/key).read_bytes(),test.read_bytes())
                    with self.assertRaises(FileExistsError):backup.restore(snap,target,'')
                    for pack in (dest/'packs').glob('*.zip'):pack.write_bytes(b'corrupt')
                    with self.assertRaises(zipfile.BadZipFile):backup.restore(snap,None,'')
if __name__=='__main__':unittest.main()
