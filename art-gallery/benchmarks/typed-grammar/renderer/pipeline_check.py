"""Check lookahead scheduling and ordered output against gallery references."""

from concurrent.futures import Future

import torch

from dag import DAG, Background, Execution
from dag_check import examples
from oracle import Oracle
from renderer import Renderer


def check_interleaving(r):
    # The first batch can finish only after the next one starts.
    job = Future()
    first = DAG(r)
    second = DAG(r)

    def release():
        job.set_result(7)
        return 8

    a = Execution(first, [first.add("flame", lambda: Background(job, lambda z: z + 2))])
    b = Execution(second, [second.add("ready", release)])
    assert a.finish(pause_on_wait=True) is None
    assert a.finish(b) == [9]
    assert b.finish() == [8]

    failed = Future()
    failed.set_exception(ValueError("worker failed"))
    dag = DAG(r)
    root = dag.add("flame", lambda: Background(failed, int))
    try:
        dag.execute([root])
    except ValueError as error:
        assert str(error) == "worker failed"
    else:
        raise AssertionError("worker error was lost")


def main():
    torch.set_num_threads(1)
    programs = list(examples())[-3:]
    with Oracle() as oracle:
        plans = oracle.prepare(programs)
        expected = torch.stack([oracle.reference(p) for p in programs]).permute(
            0, 3, 1, 2
        )
    for backend in ("thread", "process"):
        with Renderer(cpu_workers=2, cpu_backend=backend) as r:
            check_interleaving(r)
            assert list(r.render_batches([])) == []
            indices = [[0, 1], [2], [], [2, 1, 0], [0]]
            consumed = []

            def batches(indices=indices, consumed=consumed):
                for group in indices:
                    assert not torch.is_inference_mode_enabled()
                    consumed.append(group)
                    yield [plans[i] for i in group]

            outputs = r.render_batches(batches())
            for i, (ids, out) in enumerate(zip(indices, outputs, strict=True)):
                assert not torch.is_inference_mode_enabled()
                assert len(consumed) <= i + 2
                assert torch.equal(out, expected[ids])
            # Stopping consumption must leave the renderer available for reuse.
            outputs = r.render_batches([plans, plans])
            assert torch.equal(next(outputs), expected)
            outputs.close()
            assert torch.equal(r.render_prepared(plans), expected)
            print(backend, "ordered outputs matched")


if __name__ == "__main__":
    main()
