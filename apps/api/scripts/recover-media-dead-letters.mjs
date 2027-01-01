import { PubSub } from '@google-cloud/pubsub';
import { pathToFileURL } from 'node:url';

const PROJECT_ID = 'project-b34c4fa4-3cc5-4cf6-95b';
const MAX_BATCH_SIZE = 10;
const MAX_WAIT_TIMEOUT_MS = 60_000;
const MAX_REQUEST_TIMEOUT_MS = 30_000;
const ACKNOWLEDGE_OUTCOMES = new Set([
  'APPROVED',
  'REJECTED',
  'ALREADY_COMPLETED',
]);

export function parseRecoveryConfiguration(environment) {
  if (environment.APP_ENV !== 'staging') {
    throw new Error('APP_ENV must be staging.');
  }
  if (environment.GCP_PROJECT_ID !== PROJECT_ID) {
    throw new Error('GCP_PROJECT_ID does not match the approved Staging project.');
  }
  const subscriptionName = environment.PUBSUB_MEDIA_DEAD_LETTER_SUBSCRIPTION;
  if (!subscriptionName) {
    throw new Error('PUBSUB_MEDIA_DEAD_LETTER_SUBSCRIPTION is required.');
  }
  const accessToken = environment.MEDIA_RECOVERY_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error('MEDIA_RECOVERY_ACCESS_TOKEN is required.');
  }

  let apiUrl;
  try {
    apiUrl = new URL(environment.MEDIA_RECOVERY_API_ORIGIN);
  } catch {
    throw new Error('MEDIA_RECOVERY_API_ORIGIN must be a valid HTTPS origin.');
  }
  if (
    apiUrl.protocol !== 'https:'
    || apiUrl.pathname !== '/'
    || apiUrl.search
    || apiUrl.hash
    || apiUrl.username
    || apiUrl.password
  ) {
    throw new Error('MEDIA_RECOVERY_API_ORIGIN must be a valid HTTPS origin.');
  }

  const maxMessages = parseBoundedInteger(
    environment.MEDIA_RECOVERY_MAX_MESSAGES,
    5,
    1,
    MAX_BATCH_SIZE,
    'MEDIA_RECOVERY_MAX_MESSAGES',
  );
  const waitTimeoutMs = parseBoundedInteger(
    environment.MEDIA_RECOVERY_WAIT_TIMEOUT_MS,
    15_000,
    1_000,
    MAX_WAIT_TIMEOUT_MS,
    'MEDIA_RECOVERY_WAIT_TIMEOUT_MS',
  );
  const requestTimeoutMs = parseBoundedInteger(
    environment.MEDIA_RECOVERY_REQUEST_TIMEOUT_MS,
    15_000,
    1_000,
    MAX_REQUEST_TIMEOUT_MS,
    'MEDIA_RECOVERY_REQUEST_TIMEOUT_MS',
  );

  return {
    projectId: PROJECT_ID,
    subscriptionName,
    accessToken,
    apiUrl: new URL('/media/operations/dead-letter-recovery', apiUrl).toString(),
    maxMessages,
    waitTimeoutMs,
    requestTimeoutMs,
  };
}

function parseBoundedInteger(value, defaultValue, minimum, maximum, name) {
  if (value === undefined || value === '') return defaultValue;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}.`);
  }
  return parsed;
}

function parseEvent(data) {
  let event;
  try {
    event = JSON.parse(data.toString('utf8'));
  } catch {
    return null;
  }
  if (
    !event
    || typeof event !== 'object'
    || Array.isArray(event)
    || typeof event.eventId !== 'string'
    || event.eventId.length < 1
    || event.eventId.length > 256
    || typeof event.assetId !== 'string'
    || event.assetId.length < 1
    || event.assetId.length > 128
    || typeof event.objectKey !== 'string'
    || event.objectKey.length < 1
    || event.objectKey.length > 1024
    || typeof event.generation !== 'string'
    || event.generation.length < 1
    || event.generation.length > 128
    || typeof event.bucket !== 'string'
    || event.bucket.length < 1
    || event.bucket.length > 128
    || event.eventType !== 'OBJECT_FINALIZE'
  ) {
    return null;
  }
  return {
    eventId: event.eventId,
    assetId: event.assetId,
    objectKey: event.objectKey,
    generation: event.generation,
    bucket: event.bucket,
    eventType: event.eventType,
  };
}

export function recoverDeadLetterBatch(
  subscription,
  recoverEvent,
  { maxMessages, waitTimeoutMs },
) {
  if (!Number.isInteger(maxMessages) || maxMessages < 1 || maxMessages > MAX_BATCH_SIZE) {
    throw new RangeError(`maxMessages must be between 1 and ${MAX_BATCH_SIZE}.`);
  }
  if (!Number.isInteger(waitTimeoutMs) || waitTimeoutMs < 1 || waitTimeoutMs > MAX_WAIT_TIMEOUT_MS) {
    throw new RangeError(`waitTimeoutMs must be between 1 and ${MAX_WAIT_TIMEOUT_MS}.`);
  }

  return new Promise((resolve, reject) => {
    let received = 0;
    let acknowledged = 0;
    let deferred = 0;
    let active = 0;
    let timedOut = false;
    let closing = false;
    let closed = false;
    let subscriptionError;

    const cleanup = () => {
      clearTimeout(timer);
      subscription.removeListener('message', onMessage);
      subscription.removeListener('error', onError);
    };
    const finish = async () => {
      if (!closing || active > 0 || closed) return;
      closed = true;
      cleanup();
      try {
        await subscription.close();
      } catch {
        reject(new Error('Could not close the dead-letter subscription.'));
        return;
      }
      if (subscriptionError) {
        reject(new Error('Dead-letter subscription reported an error.'));
        return;
      }
      resolve({ received, acknowledged, deferred, timedOut });
    };
    const stop = () => {
      if (closing) return;
      closing = true;
      void finish();
    };
    const onError = () => {
      subscriptionError = true;
      stop();
    };
    const onMessage = (message) => {
      if (closing || received >= maxMessages) {
        message.nack();
        return;
      }
      received += 1;
      active += 1;
      void (async () => {
        const event = parseEvent(message.data);
        if (!event) {
          message.nack();
          deferred += 1;
          return;
        }

        try {
          const response = await recoverEvent(event);
          if (
            response?.acknowledge === true
            && ACKNOWLEDGE_OUTCOMES.has(response.outcome)
          ) {
            message.ack();
            acknowledged += 1;
          } else {
            message.nack();
            deferred += 1;
          }
        } catch {
          message.nack();
          deferred += 1;
        }
      })().finally(() => {
        active -= 1;
        if (received >= maxMessages) closing = true;
        void finish();
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, waitTimeoutMs);
    subscription.on('message', onMessage);
    subscription.on('error', onError);
  });
}

async function main() {
  const configuration = parseRecoveryConfiguration(process.env);
  const pubsub = new PubSub({ projectId: configuration.projectId });
  const subscription = pubsub.subscription(configuration.subscriptionName, {
    flowControl: { maxMessages: 1, allowExcessMessages: false },
  });
  try {
    const summary = await recoverDeadLetterBatch(
      subscription,
      async (event) => {
        const response = await fetch(configuration.apiUrl, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${configuration.accessToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(configuration.requestTimeoutMs),
        });
        if (!response.ok) return null;
        try {
          return await response.json();
        } catch {
          return null;
        }
      },
      configuration,
    );
    console.log(JSON.stringify(summary));
    if (summary.deferred > 0) process.exitCode = 1;
  } finally {
    await pubsub.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error('Dead-letter recovery could not be completed.');
    process.exitCode = 1;
  });
}
