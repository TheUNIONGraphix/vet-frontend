import { Kafka, logLevel } from 'kafkajs';
import { readConsultMatchNotice } from '@/lib/consultMatchNotice';
import { publishMatchNotice } from '@/lib/matchEventBus';

const TOPIC = 'matching.consult.v1';

function brokers() {
  return (process.env.KAFKA_BOOTSTRAP_SERVERS || '192.168.10.137:9092')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function startMatchEventConsumer() {
  const state = globalThis as typeof globalThis & { vetMatchConsumer?: Promise<void> };
  if (state.vetMatchConsumer) return state.vetMatchConsumer;
  state.vetMatchConsumer = consume().catch((error) => {
    delete state.vetMatchConsumer;
    throw error;
  });
  return state.vetMatchConsumer;
}

async function consume() {
  const kafka = new Kafka({ clientId: 'vet-consult-match', brokers: brokers(), logLevel: logLevel.NOTHING });
  const consumer = kafka.consumer({ groupId: 'vet-frontend-consult-match' });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPIC, fromBeginning: false });
  console.info('상담 요청 토픽을 구독했습니다.');
  await consumer.run({
    eachMessage: async ({ message }) => {
      const raw = message.value?.toString();
      if (!raw) return;
      const notice = readConsultMatchNotice(raw);
      if (!notice) return;
      publishMatchNotice(notice);
    },
  });
}
