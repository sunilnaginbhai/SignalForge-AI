import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { app } from '../server/src/index.js';

let server: ReturnType<typeof app.listen>;
let baseUrl = '';

beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

describe('HTTP API safety', () => {
  it('sets baseline security headers and blocks dataset mutations in production by default', async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('x-frame-options')).toBe('DENY');
    expect(health.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(health.headers.get('permissions-policy')).toContain('camera=()');

    const originalNodeEnv = process.env.NODE_ENV;
    const originalMutationFlag = process.env.ALLOW_DATASET_MUTATION;
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DATASET_MUTATION;
    try {
      const response = await fetch(`${baseUrl}/api/dataset/reload`, { method: 'POST' });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: 'Dataset mutation is disabled in production.'
      });
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalMutationFlag === undefined) delete process.env.ALLOW_DATASET_MUTATION;
      else process.env.ALLOW_DATASET_MUTATION = originalMutationFlag;
    }
  });

  it('returns structured errors for malformed JSON and invalid shock input', async () => {
    const malformed = await fetch(`${baseUrl}/api/shock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{'
    });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: 'Request body is not valid JSON.' });

    const invalid = await fetch(`${baseUrl}/api/shock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyCode: 'A03', kind: 'INVENTED_KIND' })
    });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({
      error: 'Shock input must contain a supported document kind, target, title, source, and passage within the size limits.'
    });
  });

  it('rate limits repeated shock requests and returns a retry hint', async () => {
    const responses: Response[] = [];
    for (let index = 0; index < 8; index += 1) {
      responses.push(await fetch(`${baseUrl}/api/shock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      }));
    }
    expect(responses.slice(0, 7).every((response) => response.status === 400)).toBe(true);
    expect(responses[7].status).toBe(429);
    expect(responses[7].headers.get('Retry-After')).toMatch(/^\d+$/);
  });
});
