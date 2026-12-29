"""Faz várias chamadas ao mesmo tempo. A nuvem troca isto, porque lá não há threads."""
from __future__ import annotations

from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from typing import TypeVar

Job = TypeVar("Job")
Result = TypeVar("Result")


def _threads(work: Callable[[Job], Result], jobs: Sequence[Job]) -> list[Result]:
    with ThreadPoolExecutor(max_workers=min(10, len(jobs))) as pool:
        return list(pool.map(work, jobs))


runner = _threads


def run_all(work: Callable[[Job], Result], jobs: Sequence[Job]) -> list[Result]:
    return runner(work, jobs) if jobs else []
