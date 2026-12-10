import amqp from 'amqplib'
import { randomUUID } from 'node:crypto'

// RabbitMQ: exchanges and queues come from infra/rabbitmq/definitions.json.
// Every message is JSON {id, type, data}, the same shape the worker uses.
const url = process.env.RABBITMQ_URL ?? 'amqp://vanta:vanta_dev@localhost:5672/'

let channelPromise: Promise<amqp.Channel> | undefined
function getChannel() {
  channelPromise ??= amqp.connect(url).then((conn) => conn.createChannel())
  return channelPromise
}

export type Message = { id: string; type: string; data: any }

export async function publish(exchange: string, routingKey: string, data: object) {
  const channel = await getChannel()
  const message: Message = { id: randomUUID(), type: routingKey, data }
  channel.publish(exchange, routingKey, Buffer.from(JSON.stringify(message)), {
    persistent: true,
    contentType: 'application/json',
  })
}

// One message at a time; acked only after the handler finishes. If it throws,
// the message goes back to the queue (the queue's delivery limit stops endless retries).
export async function consume(
  queue: string,
  handler: (message: Message) => Promise<void>,
) {
  const channel = await getChannel()
  await channel.prefetch(1)
  await channel.consume(queue, async (raw) => {
    if (!raw) return
    try {
      await handler(JSON.parse(raw.content.toString()))
      channel.ack(raw)
    } catch (err) {
      console.error('handler failed', err)
      channel.nack(raw, false, true)
    }
  })
}
