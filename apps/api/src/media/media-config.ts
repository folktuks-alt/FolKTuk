export type MediaEnvironmentConfig = {
  APP_ENV?: unknown;
  GCP_PROJECT_ID?: unknown;
  GCS_QUARANTINE_BUCKET?: unknown;
  GCS_APPROVED_BUCKET?: unknown;
  GCS_SIGNED_URL_EXPIRY_SECONDS?: unknown;
  PUBSUB_MEDIA_SUBSCRIPTION?: unknown;
  MEDIA_SCANNER_URL?: unknown;
  MEDIA_SCANNER_AUDIENCE?: unknown;
  MEDIA_SCANNER_TIMEOUT_MS?: unknown;
};

export function validateMediaEnvironment(config: MediaEnvironmentConfig) {
  const appEnv = config.APP_ENV;
  if (appEnv !== 'staging' && appEnv !== 'production') return config;

  const required = [
    'GCP_PROJECT_ID',
    'GCS_QUARANTINE_BUCKET',
    'GCS_APPROVED_BUCKET',
    'PUBSUB_MEDIA_SUBSCRIPTION',
    'MEDIA_SCANNER_URL',
    'MEDIA_SCANNER_AUDIENCE',
  ] as const;
  for (const key of required) {
    if (typeof config[key] !== 'string' || config[key].trim().length === 0) {
      throw new Error(`${key} must be configured for ${appEnv}.`);
    }
  }

  const scannerUrl = new URL(String(config.MEDIA_SCANNER_URL));
  if (
    scannerUrl.protocol !== 'https:' ||
    scannerUrl.username ||
    scannerUrl.password
  ) {
    throw new Error('MEDIA_SCANNER_URL must be an HTTPS URL without credentials.');
  }

  const expiry = config.GCS_SIGNED_URL_EXPIRY_SECONDS;
  if (
    expiry !== undefined &&
    (typeof expiry !== 'string' || !/^[1-9]\d*$/.test(expiry))
  ) {
    throw new Error('GCS_SIGNED_URL_EXPIRY_SECONDS must be a positive integer.');
  }
  if (expiry !== undefined && Number(expiry) > 900) {
    throw new Error('GCS_SIGNED_URL_EXPIRY_SECONDS must not exceed 900 seconds.');
  }
  const timeout = config.MEDIA_SCANNER_TIMEOUT_MS;
  if (
    timeout !== undefined &&
    (typeof timeout !== 'string' || !/^[1-9]\d*$/.test(timeout))
  ) {
    throw new Error('MEDIA_SCANNER_TIMEOUT_MS must be a positive integer.');
  }
  if (timeout !== undefined && Number(timeout) > 120_000) {
    throw new Error('MEDIA_SCANNER_TIMEOUT_MS must not exceed 120000 milliseconds.');
  }
  return config;
}
