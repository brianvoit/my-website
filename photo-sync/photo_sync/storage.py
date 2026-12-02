"""Where processed photos go: Cloudflare R2, or a local folder (tests and examples)."""

from __future__ import annotations

import urllib.error
import urllib.request
from pathlib import Path
from typing import Protocol

# File names change whenever a photo changes, so every file can be cached forever.
CACHE_CONTROL = "public, max-age=31536000, immutable"


class StorageError(Exception):
    pass


class Storage(Protocol):
    def url(self, key: str) -> str: ...
    def exists(self, key: str) -> bool: ...
    def put(self, key: str, data: bytes, content_type: str) -> None: ...


class LocalStorage:
    """Writes files into a folder that the site serves at base_url (e.g. public/)."""

    def __init__(self, root: Path, base_url: str):
        self.root = root
        self.base_url = base_url.rstrip("/")

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"

    def exists(self, key: str) -> bool:
        return (self.root / key).exists()

    def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


class R2Storage:
    """Cloudflare R2 through its S3-compatible API. Public reads go through base_url
    (the custom domain connected to the bucket), never through the API."""

    def __init__(self, account_id: str, access_key_id: str, secret_access_key: str, bucket: str, base_url: str):
        import boto3
        from botocore.config import Config as BotoConfig

        self.bucket = bucket
        self.base_url = base_url.rstrip("/")
        self.client = boto3.client(
            "s3",
            endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=access_key_id,
            aws_secret_access_key=secret_access_key,
            region_name="auto",
            config=BotoConfig(retries={"max_attempts": 5, "mode": "standard"}),
        )

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"

    def exists(self, key: str) -> bool:
        from botocore.exceptions import ClientError

        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError as err:
            if err.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
                return False
            raise StorageError(f"Couldn't check {key} in R2: {err}") from err

    def put(self, key: str, data: bytes, content_type: str) -> None:
        try:
            self.client.put_object(
                Bucket=self.bucket, Key=key, Body=data, ContentType=content_type, CacheControl=CACHE_CONTROL
            )
        except Exception as err:  # botocore raises several unrelated types
            raise StorageError(f"Couldn't upload {key} to R2: {err}") from err


def check_public(url: str) -> None:
    """Make sure an uploaded file can actually be seen by visitors."""
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "photo-sync"})
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            if res.status == 200:
                return
            status = res.status
    except urllib.error.HTTPError as err:
        status = err.code
    except urllib.error.URLError as err:
        raise StorageError(f"{url} can't be reached ({err.reason}). Is the custom domain connected to the bucket?") from err
    raise StorageError(f"{url} returned {status}. Is the custom domain connected to the bucket and public?")
