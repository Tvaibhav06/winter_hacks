import { describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { ApiClientError, createApiClient } from '../services/api';

describe('API Client', () => {
  it('attaches Bearer token from token provider', async () => {
    let capturedAuth: string | undefined;
    const adapter: AxiosAdapter = async (config) => {
      capturedAuth = config.headers?.Authorization as string | undefined;
      return {
        data: { success: true, data: { ok: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const client = createApiClient({
      baseURL: 'https://example.test',
      getToken: async () => 'jwt-token-123',
    });
    client.defaults.adapter = adapter;

    const res = await client.get('/api/v1/me');
    expect(res.data.data.ok).toBe(true);
    expect(capturedAuth).toBe('Bearer jwt-token-123');
  });

  it('refreshes token once on 401 and retries request', async () => {
    const tokens: Array<boolean | undefined> = [];
    let attempt = 0;

    const adapter: AxiosAdapter = async (config) => {
      attempt++;
      if (attempt === 1) {
        throw {
          isAxiosError: true,
          config,
          response: {
            status: 401,
            data: { success: false, error: { code: 'UNAUTHENTICATED', message: 'Expired' } },
          },
        };
      }
      return {
        data: { success: true, data: [] },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const onUnauthorized = vi.fn();
    const client = createApiClient({
      baseURL: 'https://example.test',
      getToken: async (forceRefresh) => {
        tokens.push(forceRefresh);
        return forceRefresh ? 'fresh-token' : 'stale-token';
      },
      onUnauthorized,
    });
    client.defaults.adapter = adapter;

    const res = await client.get('/api/v1/inventory-lots');
    expect(res.status).toBe(200);
    expect(tokens).toEqual([false, true]);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('calls onUnauthorized when token refresh fails after 401', async () => {
    const adapter: AxiosAdapter = async (config) => {
      throw {
        isAxiosError: true,
        config,
        response: {
          status: 401,
          data: { success: false, error: { code: 'UNAUTHENTICATED', message: 'Invalid token' } },
        },
      };
    };

    const onUnauthorized = vi.fn();
    const client = createApiClient({
      baseURL: 'https://example.test',
      getToken: async (forceRefresh) => (forceRefresh ? null : 'stale-token'),
      onUnauthorized,
    });
    client.defaults.adapter = adapter;

    await expect(client.get('/api/v1/me')).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('classifies 501 NOT_IMPLEMENTED and 403 FORBIDDEN errors accurately', async () => {
    const adapter: AxiosAdapter = async (config) => {
      const status = config.url?.includes('forbidden') ? 403 : 501;
      const code = status === 403 ? 'FORBIDDEN' : 'NOT_IMPLEMENTED';
      throw {
        isAxiosError: true,
        config,
        response: {
          status,
          data: { success: false, error: { code, message: `${code} error` } },
        },
      };
    };

    const client = createApiClient({
      baseURL: 'https://example.test',
      getToken: async () => 'token',
    });
    client.defaults.adapter = adapter;

    await expect(client.get('/api/v1/shelter-needs')).rejects.toMatchObject({
      isNotImplemented: true,
      status: 501,
    });
    await expect(client.get('/api/v1/forbidden')).rejects.toMatchObject({
      isForbidden: true,
      status: 403,
    });
  });
});
