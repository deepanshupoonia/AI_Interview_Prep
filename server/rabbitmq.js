const amqp = require('amqplib');

let connection = null;
let channel = null;

const getQueueName = () => process.env.RABBITMQ_QUEUE || 'interview-jobs';

const connectRabbitMQ = async () => {
  if (!process.env.RABBITMQ_URL) {
    console.warn('RABBITMQ_URL is not configured; RabbitMQ integration is disabled.');
    return null;
  }

  if (channel) return channel;

  try {
    connection = await amqp.connect(process.env.RABBITMQ_URL);
    channel = await connection.createChannel();
    await channel.assertQueue(getQueueName(), { durable: true });

    connection.on('error', (error) => {
      console.error(`RabbitMQ connection error: ${error.message}`);
    });

    connection.on('close', () => {
      connection = null;
      channel = null;
      console.warn('RabbitMQ connection closed.');
    });

    console.log(`RabbitMQ connected; queue '${getQueueName()}' is ready.`);
    return channel;
  } catch (error) {
    connection = null;
    channel = null;
    throw new Error(`RabbitMQ connection failed: ${error.message}`);
  }
};

const publishToQueue = async (payload) => {
  const activeChannel = channel || await connectRabbitMQ();

  if (!activeChannel) return false;

  return activeChannel.sendToQueue(
    getQueueName(),
    Buffer.from(JSON.stringify(payload)),
    { persistent: true, contentType: 'application/json' }
  );
};

module.exports = {
  connectRabbitMQ,
  publishToQueue
};
