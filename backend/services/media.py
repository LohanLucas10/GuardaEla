"""Onde ficam os áudios dos registros. Aqui é uma pasta; na nuvem, o banco."""
from __future__ import annotations

from pathlib import Path

from config import get_settings


class Folder:
    def _path(self, name: str) -> Path:
        root = Path(get_settings().media_root).resolve()
        # Registros antigos guardavam o caminho inteiro; os novos, só o nome.
        path = (Path(name) if Path(name).is_absolute() or name.startswith("media") else root / name).resolve()
        if root not in path.parents:
            raise FileNotFoundError(name)
        return path

    def save(self, name: str, data: bytes) -> None:
        path = self._path(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def read(self, name: str) -> bytes:
        return self._path(name).read_bytes()

    def delete(self, name: str) -> None:
        self._path(name).unlink(missing_ok=True)


store = Folder()
