"""RabbitMQ for the worker: publish() and consume(). Queues are declared in infra/rabbitmq/definitions.json.

Messages are JSON envelopes {id, type, data}, the same shape the API's bus.py uses.
"""
import json
import logging
import os
import uuid

import aio_pika

log = logging.getLogger("bus")
MAX_ATTEMPTS = 3  # the queue also sets x-delivery-limit=3
_channel = None


def _fields(envelope: dict) -> dict:
    """Log fields for a message: its type and the video or case it is about, to follow one job in Grafana.

    Progress messages (several a second during a job) are logged at DEBUG, so not shown by default.
    """
    data = envelope["data"]
    ids = {key: data[key] for key in ("video_id", "case_id") if key in data}
    return {"type": envelope["type"], **ids}


def _level(envelope: dict) -> int:
    return logging.DEBUG if envelope["type"].endswith(".progress") else logging.INFO


async def _get_channel():
    global _channel
    if _channel is None or _channel.is_closed:
        connection = await aio_pika.connect_robust(os.environ["RABBITMQ_URL"])
        _channel = await connection.channel()
    return _channel


async def publish(exchange: str, routing_key: str, data: dict):
    envelope = {"id": uuid.uuid4().hex, "type": routing_key, "data": data}
    message = aio_pika.Message(
        json.dumps(envelope).encode(),
        content_type="application/json",
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
    )
    target = await (await _get_channel()).get_exchange(exchange, ensure=False)
    await target.publish(message, routing_key=routing_key)
    log.log(_level(envelope), "message published", extra=_fields(envelope))


async def consume(queue_name: str, handler):
    """One message at a time; ack only after the handler finishes.

    On an exception the message is requeued; after MAX_ATTEMPTS it is rejected and the
    queue's dead-letter exchange moves it to `dead-letter`.
    """
    channel = await _get_channel()
    await channel.set_qos(prefetch_count=1)
    # declare_queue (passive: only checks it exists) registers the queue on the robust channel, so after
    # a lost connection it is re-declared and this consumer restarted. get_queue(ensure=False) is not.
    queue = await channel.declare_queue(queue_name, passive=True)
    log.info("consuming %s", queue_name)
    # Failures per message id. Counted here because RabbitMQ does not count a nack with requeue
    # towards x-delivery-limit, so a message that always fails would otherwise be retried forever.
    failures: dict[str, int] = {}
    async with queue.iterator() as messages:
        async for message in messages:
            envelope = json.loads(message.body)
            try:
                await handler(envelope)
                await message.ack()
                log.log(_level(envelope), "message handled", extra=_fields(envelope))
                failures.pop(envelope["id"], None)
            except Exception:
                attempt = failures[envelope["id"]] = failures.get(envelope["id"], 0) + 1
                log.exception("handler failed (attempt %d)", attempt, extra=_fields(envelope))
                if attempt >= MAX_ATTEMPTS:
                    del failures[envelope["id"]]
                await message.nack(requeue=attempt < MAX_ATTEMPTS)
