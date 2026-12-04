type ApiServer = {
  enableShutdownHooks(): unknown;
  listen(port: number, hostname: string): Promise<unknown>;
};

const DEFAULT_PORT = 3000;
const INVALID_PORT_MESSAGE =
  'PORT must be an integer TCP port from 1 to 65535; leave it unset or empty to use the local default of 3000.';

function resolvePort(configuredPort: string | undefined): number {
  if (configuredPort === undefined || configuredPort === '') return DEFAULT_PORT;
  if (!/^\d+$/.test(configuredPort)) throw new Error(INVALID_PORT_MESSAGE);

  const port = Number(configuredPort);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error(INVALID_PORT_MESSAGE);
  }
  return port;
}

export async function listenForRequests(
  app: ApiServer,
  configuredPort = process.env.PORT,
) {
  const port = resolvePort(configuredPort);
  app.enableShutdownHooks();
  await app.listen(port, '0.0.0.0');
  return port;
}
