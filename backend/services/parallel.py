"""Fazer várias chamadas ao mesmo tempo e esperar. A nuvem troca os dois: lá não há threads,
e o relógio para enquanto o código roda, então um time.sleep nunca acabaria."""
from __future__ import annotations

import time

from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from typing import TypeVar

Job = TypeVar("Job")
Result = TypeVar("Result")


def _threads(work: Callable[[Job], Result], jobs: Sequence[Job]) -> list[Result]:
    with ThreadPoolExecutor(max_workers=min(10, len(jobs))) as pool:
        return list(pool.map(work, jobs))


runner = _threads
sleep = time.sleep


def run_all(work: Callable[[Job], Result], jobs: Sequence[Job]) -> list[Result]:
    return runner(work, jobs) if jobs else []
