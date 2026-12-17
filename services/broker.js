import amqp from 'amqplib';

export const exchange = process.env.LOG_EXCHANGE || 'pawconnect.logs';
export const queue = process.env.LOG_QUEUE || 'pawconnect.logging';
export const key = process.env.LOG_KEY || 'log';

export async function openBroker() {
    const connection = await amqp.connect({
        hostname: process.env.RABBITMQ_HOST || 'localhost',
        username: process.env.RABBITMQ_USER,
        password: process.env.RABBITMQ_PASSWORD,
        heartbeat: 10
    }, { timeout: 3000 });
    connection.on('error', () => console.error('RabbitMQ connection error'));
    try {
        const channel = await connection.createConfirmChannel();
        channel.on('error', () => console.error('RabbitMQ channel error'));
        await channel.assertExchange(exchange, 'direct', { durable: true });
        await channel.assertQueue(queue, { durable: true });
        await channel.bindQueue(queue, exchange, key);
        return { connection, channel };
    } catch (error) {
        await connection.close().catch(() => {});
        throw error;
    }
}
