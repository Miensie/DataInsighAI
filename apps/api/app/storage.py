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


class S3Storage:
    """Stockage compatible S3 (AWS S3, Supabase Storage, Cloudflare R2, MinIO…). Identifiants lus par boto3 dans l'environnement :
    AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION (région du projet pour Supabase, « auto » pour Cloudflare R2).
    Testé avec un S3 simulé (moto), pas contre un vrai fournisseur."""
    def __init__(self, bucket: str, endpoint_url: str = "", force_path_style: bool = False):
        import boto3
        from botocore.config import Config
        self.bucket = bucket
        cfg = Config(s3={"addressing_style": "path"}) if force_path_style else None
        self.client = boto3.client("s3", endpoint_url=endpoint_url or None, config=cfg)

    def save(self, key, src):
        self.client.upload_file(str(src), self.bucket, key)

    def fetch(self, key, dest):
        from botocore.exceptions import ClientError
        try:
            self.client.download_file(self.bucket, key, str(dest))
        except ClientError as e:  # même contrat que le stockage local
            if e.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
                raise FileNotFoundError(key) from e
            raise

    def delete(self, key):
        self.client.delete_object(Bucket=self.bucket, Key=key)


_storage: Storage | None = None


def get_storage() -> Storage:
    global _storage
    if _storage is None:
        s = get_settings()
        _storage = S3Storage(s.s3_bucket, s.s3_endpoint_url, s.s3_force_path_style) if s.storage_backend == "s3" else LocalStorage(s.storage_dir)
    return _storage
