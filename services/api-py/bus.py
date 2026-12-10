"""RabbitMQ: publish() and consume(). Queues are declared in infra/rabbitmq/definitions.json.

Messages are JSON envelopes {id, type, data}, the same shape the worker uses.
"""
import json
import logging
import uuid

import aio_pika

from config import RABBITMQ_URL

log = logging.getLogger("bus")
MAX_ATTEMPTS = 3  # the queue also sets x-delivery-limit=3
_channel = None


async def _get_channel():
    global _channel
    if _channel is None or _channel.is_closed:
        connection = await aio_pika.connect_robust(RABBITMQ_URL)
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


async def consume(queue_name: str, handler):
    """One message at a time; acked only after the handler finishes.

    If the handler fails the message is requeued; after MAX_ATTEMPTS it is rejected and the
    queue's dead-letter exchange takes it.
    """
    channel = await _get_channel()
    await channel.set_qos(prefetch_count=1)
    # declare_queue (passive: only checks it exists) registers the queue on the robust channel, so after
    # a lost connection it is re-declared and this consumer restarted. get_queue(ensure=False) is not.
    queue = await channel.declare_queue(queue_name, passive=True)
    async with queue.iterator() as messages:
        async for message in messages:
            try:
                await handler(json.loads(message.body))
                await message.ack()
            except Exception:
                attempt = int(message.headers.get("x-delivery-count", 0)) + 1
                log.exception("handler failed (attempt %d)", attempt)
                await message.nack(requeue=attempt < MAX_ATTEMPTS)
