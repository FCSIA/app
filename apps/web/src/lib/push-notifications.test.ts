import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { subscribeBrowserToPush } from './push-notifications';

describe('browser push subscription', () => {
  const subscribe = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { PushManager: {}, Notification: {}, atob });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: vi.fn().mockResolvedValue({
          active: {},
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(null),
            subscribe,
          },
        }),
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    subscribe.mockReset();
  });

  test('rejects when the browser never finishes subscribing', async () => {
    subscribe.mockReturnValue(new Promise(() => {}));
    const result = expect(subscribeBrowserToPush('AQID', 'granted'))
      .rejects.toThrow('Your browser could not connect to its push service.');

    await vi.advanceTimersByTimeAsync(20_000);

    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  test('returns a working subscription and clears the timeout', async () => {
    const subscription = { endpoint: 'https://push.example/subscription' };
    subscribe.mockResolvedValue(subscription);

    await expect(subscribeBrowserToPush('AQID', 'granted')).resolves.toBe(subscription);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('preserves browser errors and clears the timeout', async () => {
    subscribe.mockRejectedValue(new Error('Push service unavailable'));

    await expect(subscribeBrowserToPush('AQID', 'granted'))
      .rejects.toThrow('Push service unavailable');
    expect(vi.getTimerCount()).toBe(0);
  });
});
