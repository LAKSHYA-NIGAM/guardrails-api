import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const src = fileURLToPath(new URL('../../src', import.meta.url));

test('the Upstash adapter has every Redis command the application calls', async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test';
  const { default: redis } = await import('../../src/config/redis.js');
  assert.equal(redis.isUpstash, true);

  const used = new Set();
  for (const file of readdirSync(src, { recursive: true })) {
    if (!file.endsWith('.js') || path.basename(file) === 'redis.js') continue;
    const text = readFileSync(path.join(src, file), 'utf8');
    for (const [, name] of text.matchAll(/\bredis\s*\.(\w+)\(/g)) used.add(name);
  }
  assert.ok(used.has('incr'));
  assert.deepEqual([...used].filter((name) => typeof redis[name] !== 'function'), []);
});
