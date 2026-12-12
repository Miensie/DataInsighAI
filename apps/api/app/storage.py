"""Abstraction de stockage des fichiers importés (local par défaut ; S3 compatible)."""
from __future__ import annotations

import shutil
from pathlib import Path
from typing import Protocol

from .config import get_settings


class Storage(Protocol):
    def save(self, key: str, src: Path) -> None: ...
    def fetch(self, key: str, dest: Path) -> None: ...
    def delete(self, key: str) -> None: ...


class LocalStorage:
    def __init__(self, root: str):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        p = (self.root / key).resolve()
        if self.root not in p.parents:  # protection contre la traversée de répertoires
            raise ValueError("Clé de stockage invalide")
        return p

    def save(self, key, src):
        dst = self._path(key)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)

    def fetch(self, key, dest):
        shutil.copyfile(self._path(key), dest)

    def delete(self, key):
        self._path(key).unlink(missing_ok=True)


class S3Storage:  # NON TESTÉ dans cette livraison : à valider contre MinIO/S3 réel
    def __init__(self, bucket: str, endpoint_url: str = ""):
        import boto3
        self.bucket = bucket
        self.client = boto3.client("s3", endpoint_url=endpoint_url or None)

    def save(self, key, src):
        self.client.upload_file(str(src), self.bucket, key)

    def fetch(self, key, dest):
        self.client.download_file(self.bucket, key, str(dest))

    def delete(self, key):
        self.client.delete_object(Bucket=self.bucket, Key=key)


_storage: Storage | None = None


def get_storage() -> Storage:
    global _storage
    if _storage is None:
        s = get_settings()
        _storage = S3Storage(s.s3_bucket, s.s3_endpoint_url) if s.storage_backend == "s3" else LocalStorage(s.storage_dir)
    return _storage
