import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import {
  parseRecoveryConfiguration,
  recoverDeadLetterBatch,
} from './recover-media-dead-letters.mjs';

const event = {
  eventId: 'event-1',
  assetId: 'asset-1',
  objectKey: 'quarantine/profile/user-1/asset-1/avatar',
  generation: 'generation-1',
  bucket: 'folktuk-staging-media-quarantine',
  eventType: 'OBJECT_FINALIZE',
};

class FakeSubscription extends EventEmitter {
  closed = false;

  async close() {
    this.closed = true;
  }

  deliver(data) {
    const message = {
      data: Buffer.from(data),
      acked: false,
      nacked: false,
      ack() {
        this.acked = true;
      },
      nack() {
        this.nacked = true;
      },
    };
    this.emit('message', message);
    return message;
  }
}

test('parses only Staging configuration for the approved project and bounded values', () => {
  const config = parseRecoveryConfiguration({
    APP_ENV: 'staging',
    GCP_PROJECT_ID: 'project-b34c4fa4-3cc5-4cf6-95b',
    PUBSUB_MEDIA_DEAD_LETTER_SUBSCRIPTION: 'operator-configured-subscription',
    MEDIA_RECOVERY_ACCESS_TOKEN: 'token-not-logged',
    MEDIA_RECOVERY_API_ORIGIN: 'https://staging-api.example.test',
    MEDIA_RECOVERY_MAX_MESSAGES: '10',
  });

  assert.equal(config.maxMessages, 10);
  assert.equal(config.apiUrl, 'https://staging-api.example.test/media/operations/dead-letter-recovery');
  assert.throws(
    () => parseRecoveryConfiguration({
      APP_ENV: 'production',
      GCP_PROJECT_ID: 'project-b34c4fa4-3cc5-4cf6-95b',
    }),
    /APP_ENV must be staging/,
  );
  assert.throws(
    () => parseRecoveryConfiguration({
      APP_ENV: 'staging',
      GCP_PROJECT_ID: 'another-project',
    }),
    /approved Staging project/,
  );
  assert.throws(
    () => parseRecoveryConfiguration({
      APP_ENV: 'staging',
      GCP_PROJECT_ID: 'project-b34c4fa4-3cc5-4cf6-95b',
      PUBSUB_MEDIA_DEAD_LETTER_SUBSCRIPTION: 'subscription',
      MEDIA_RECOVERY_ACCESS_TOKEN: 'token',
      MEDIA_RECOVERY_API_ORIGIN: 'http://api.example.test',
    }),
    /valid HTTPS origin/,
  );
});

test('acks only explicit terminal outcomes and preserves the original event', async () => {
  const subscription = new FakeSubscription();
  const recovered = [];
  const batch = recoverDeadLetterBatch(
    subscription,
    async (received) => {
      recovered.push(received);
      return { acknowledge: true, outcome: 'APPROVED' };
    },
    { maxMessages: 1, waitTimeoutMs: 1_000 },
  );

  const message = subscription.deliver(JSON.stringify(event));
  const result = await batch;

  assert.deepEqual(recovered, [event]);
  assert.equal(message.acked, true);
  assert.equal(message.nacked, false);
  assert.equal(result.acknowledged, 1);
  assert.equal(subscription.closed, true);
});

test('nacks malformed, unrelated and unconfirmed work without acknowledging', async () => {
  const subscription = new FakeSubscription();
  const batch = recoverDeadLetterBatch(
    subscription,
    async () => ({ acknowledge: false, outcome: 'FAILED' }),
    { maxMessages: 2, waitTimeoutMs: 1_000 },
  );

  const malformed = subscription.deliver('{');
  const unconfirmed = subscription.deliver(JSON.stringify(event));
  const result = await batch;

  assert.equal(malformed.acked, false);
  assert.equal(malformed.nacked, true);
  assert.equal(unconfirmed.acked, false);
  assert.equal(unconfirmed.nacked, true);
  assert.equal(result.deferred, 2);
});

test('nacks when the recovery API fails and enforces the per-run batch cap', async () => {
  const subscription = new FakeSubscription();
  const batch = recoverDeadLetterBatch(
    subscription,
    async () => {
      throw new Error('private response detail');
    },
    { maxMessages: 1, waitTimeoutMs: 1_000 },
  );

  const message = subscription.deliver(JSON.stringify(event));
  const result = await batch;

  assert.equal(message.acked, false);
  assert.equal(message.nacked, true);
  assert.equal(result.deferred, 1);
  assert.throws(
    () => recoverDeadLetterBatch(subscription, async () => null, {
      maxMessages: 11,
      waitTimeoutMs: 1_000,
    }),
    /maxMessages must be between 1 and 10/,
  );
});

test('closes after a bounded wait when no dead-letter message is available', async () => {
  const subscription = new FakeSubscription();
  const result = await recoverDeadLetterBatch(
    subscription,
    async () => ({ acknowledge: true, outcome: 'APPROVED' }),
    { maxMessages: 1, waitTimeoutMs: 5 },
  );

  assert.equal(result.received, 0);
  assert.equal(result.timedOut, true);
  assert.equal(subscription.closed, true);
});
