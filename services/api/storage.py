"""File storage: an S3 bucket (SeaweedFS). Everything else refers to files by key (like raw/<id>.mp4)."""
import asyncio
import logging

import boto3
from botocore.config import Config

from config import S3_ACCESS_KEY, S3_BUCKET, S3_ENDPOINT, S3_SECRET_KEY

log = logging.getLogger("storage")
s3 = boto3.client(
    "s3",
    endpoint_url=S3_ENDPOINT,
    region_name="us-east-1",  # required by the SDK, SeaweedFS ignores it
    aws_access_key_id=S3_ACCESS_KEY,
    aws_secret_access_key=S3_SECRET_KEY,
    config=Config(s3={"addressing_style": "path"}),  # http://host/bucket/key, not http://bucket.host/key
)


async def save_raw(video_id, fileobj, ext) -> str:
    """Streams the upload into the bucket (in parts, so 1 GB never sits in memory); returns the key."""
    key = f"raw/{video_id}{ext}"
    # boto3 is blocking, so it runs in a thread to keep the server responsive.
    await asyncio.to_thread(s3.upload_fileobj, fileobj, S3_BUCKET, key)
    return key


async def save_leak(case_id, fileobj, ext) -> str:
    """Same as save_raw, for a leaked recording under leaks/."""
    key = f"leaks/{case_id}{ext}"
    await asyncio.to_thread(s3.upload_fileobj, fileobj, S3_BUCKET, key)
    return key


def stream(key):
    """Opens a file in the bucket: (chunk iterator, size). Raises KeyError if the file does not exist."""
    try:
        obj = s3.get_object(Bucket=S3_BUCKET, Key=key)
    except s3.exceptions.NoSuchKey:
        raise KeyError(key) from None
    return obj["Body"].iter_chunks(64 * 1024), obj["ContentLength"]


def delete_prefix(prefix):
    """Deletes every file whose key starts with prefix. Logs errors and never raises: the database
    row is already gone, so a leftover file is only wasted space."""
    deleted = 0
    try:
        pages = s3.get_paginator("list_objects_v2").paginate(Bucket=S3_BUCKET, Prefix=prefix)
        for page in pages:  # a page holds up to 1000 keys, which is also delete_objects' limit
            keys = [{"Key": obj["Key"]} for obj in page.get("Contents", [])]
            if keys:
                s3.delete_objects(Bucket=S3_BUCKET, Delete={"Objects": keys})
                deleted += len(keys)
    except Exception:
        log.exception("could not delete files", extra={"prefix": prefix, "deleted": deleted})
        return
    log.info("files deleted", extra={"prefix": prefix, "deleted": deleted})


_tasks = set()  # a task nobody refers to can be garbage-collected before it finishes


def delete_in_background(prefixes):
    """Deletes the files after the response has been sent (boto3 blocks, so each runs in a thread)."""

    async def run():
        for prefix in prefixes:
            await asyncio.to_thread(delete_prefix, prefix)

    task = asyncio.create_task(run())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


def video_prefixes(video_id):
    """Where a video's files are: the upload, and the HLS segments (both variants)."""
    return [f"raw/{video_id}", f"hls/{video_id}/"]
