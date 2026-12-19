import { afterEach, jest } from '@jest/globals';
import { listenForRequests } from './api-listener';

const originalPort = process.env.PORT;

function createApplication() {
  return {
    enableShutdownHooks: jest.fn(),
    listen: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
  };
}

describe('listenForRequests', () => {
  afterEach(() => {
    if (originalPort === undefined) {
      delete process.env.PORT;
    } else {
      process.env.PORT = originalPort;
    }
  });

  it('uses the configured port, binds publicly, and enables shutdown hooks', async () => {
    const app = createApplication();
    process.env.PORT = '8080';

    await expect(listenForRequests(app)).resolves.toBe(8080);

    expect(app.enableShutdownHooks).toHaveBeenCalledTimes(1);
    expect(app.listen).toHaveBeenCalledWith(8080, '0.0.0.0');
  });

  it('defaults to port 3000 when PORT is absent', async () => {
    const app = createApplication();
    delete process.env.PORT;

    await expect(listenForRequests(app)).resolves.toBe(3000);

    expect(app.listen).toHaveBeenCalledWith(3000, '0.0.0.0');
  });

  it('defaults to port 3000 when PORT is empty', async () => {
    const app = createApplication();
    process.env.PORT = '';

    await expect(listenForRequests(app)).resolves.toBe(3000);

    expect(app.listen).toHaveBeenCalledWith(3000, '0.0.0.0');
  });

  it.each([
    { description: 'zero', value: '0' },
    { description: 'whitespace-only', value: '   ' },
    { description: 'non-numeric', value: 'not-a-port' },
    { description: 'negative', value: '-3000' },
    { description: 'decimal', value: '3000.5' },
    { description: 'out-of-range', value: '65536' },
  ])('rejects a $description PORT value', async ({ value }) => {
    const app = createApplication();
    process.env.PORT = value;

    await expect(listenForRequests(app)).rejects.toThrow(
      'PORT must be an integer TCP port from 1 to 65535',
    );
    expect(app.enableShutdownHooks).not.toHaveBeenCalled();
    expect(app.listen).not.toHaveBeenCalled();
  });
});
