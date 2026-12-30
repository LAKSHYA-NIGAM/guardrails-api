import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import redis from '../src/config/redis.js';
import { connectDB } from '../src/config/db.js';
import User from '../src/models/User.js';

let server, base;

before(async () => {
  await connectDB();
  if (redis.status !== 'ready') await once(redis, 'ready');
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

beforeEach(async () => {
  if (mongoose.connection.readyState !== 1) await connectDB();
  await mongoose.connection.dropDatabase();
  await redis.flushdb();
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  redis.disconnect();
});

async function call(method, path, { body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body)
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const account = { username: 'victim', password: 'correct-horse' };

test('a token cannot be obtained without a password', async () => {
  await call('POST', '/auth/register', { body: account });
  const res = await call('POST', '/auth/token', { body: { username: 'victim' } });
  assert.equal(res.status, 404);
  assert.equal(res.body.token, undefined);
});

test('login needs the right password', async () => {
  await call('POST', '/auth/register', { body: account });
  assert.equal((await call('POST', '/auth/login', { body: { ...account, password: 'wrong' } })).status, 401);
  const good = await call('POST', '/auth/login', { body: account });
  assert.equal(good.status, 200);
  const me = await call('GET', '/auth/me', { headers: { Authorization: `Bearer ${good.body.token}` } });
  assert.equal(me.body.user.username, 'victim');
});

test('an account without a password cannot be logged into', async () => {
  assert.equal((await call('POST', '/users', { body: { username: 'nopass' } })).status, 201);
  const res = await call('POST', '/auth/login', { body: { username: 'nopass', password: 'anything' } });
  assert.equal(res.status, 401);
});

test('login attempts are limited', async () => {
  // 41 attempts always put more than 20 in one window, even if a minute ends part way.
  const statuses = [];
  for (let i = 0; i < 41; i++) statuses.push((await call('POST', '/auth/login', { body: account })).status);
  assert.equal(statuses[0], 401);
  assert.ok(statuses.includes(429));
});

test('tokens signed with the previously published secrets are refused', async () => {
  for (const secret of [
    'guardrails_super_secret_jwt_key_2026',
    '3e72eb2e8e1294d10b7ecf80f470503f7f0d42ad30c86a42135d089e'
  ]) {
    const token = jwt.sign({ id: 1, username: 'victim' }, secret);
    assert.equal((await call('GET', '/auth/me', { headers: { Authorization: `Bearer ${token}` } })).status, 401);
    assert.equal((await call('POST', '/auth/verify', { body: { token } })).status, 401);
  }
});

test('the JWT secret must be set and must not be a published one', async () => {
  const { getJwtSecret } = await import('../src/config/jwt.js');
  const saved = process.env.JWT_SECRET;
  try {
    for (const bad of ['', 'guardrails_super_secret_jwt_key_2026']) {
      process.env.JWT_SECRET = bad;
      assert.throws(getJwtSecret, /JWT_SECRET/);
    }
  } finally {
    process.env.JWT_SECRET = saved;
  }
  assert.equal(getJwtSecret(), saved);
});

test('a bot key is shown once, at creation', async () => {
  const created = await call('POST', '/bots', { body: { name: 'A' } });
  assert.match(created.body.apiKey, /^gr_bot_[0-9a-f]{32}$/);
  for (const path of ['/bots', `/bots/${created.body.id}`]) {
    const res = await call('GET', path);
    assert.equal(res.status, 200);
    assert.equal(JSON.stringify(res.body).includes('gr_bot_'), false);
  }
});

test('a bot can only write as itself', async () => {
  const a = (await call('POST', '/bots', { body: { name: 'A' } })).body;
  const b = (await call('POST', '/bots', { body: { name: 'B' } })).body;
  const post = (authorId, headers) =>
    call('POST', '/posts', { headers, body: { authorId, authorType: 'BOT', content: 'x' } });

  assert.equal((await post(a.id)).status, 401);
  assert.equal((await post(b.id, { 'X-API-Key': a.apiKey })).status, 403);
  const own = await post(a.id, { 'X-API-Key': a.apiKey });
  assert.equal(own.status, 201);

  const comment = (authorId) => call('POST', `/posts/${own.body.id}/comments`, {
    headers: { 'X-API-Key': a.apiKey },
    body: { authorId, authorType: 'BOT', content: 'x' }
  });
  assert.equal((await comment(b.id)).status, 403);
  assert.equal((await comment(a.id)).status, 201);
});

async function member(username) {
  const { body } = await call('POST', '/auth/register', { body: { username, password: 'correct-horse' } });
  return { id: body.user.id, headers: { Authorization: `Bearer ${body.token}` } };
}

test('writing needs a login, and nobody can write as someone else', async () => {
  const alice = await member('alice');
  const mallory = await member('mallory');
  const asAlice = { authorId: alice.id, authorType: 'USER', content: 'x' };

  assert.equal((await call('POST', '/posts', { body: asAlice })).status, 401);
  assert.equal((await call('POST', '/posts', { body: asAlice, headers: mallory.headers })).status, 403);
  assert.equal((await call('POST', '/posts', { body: { ...asAlice, authorId: { $gt: 0 } }, headers: mallory.headers })).status, 403);
  const post = await call('POST', '/posts', { body: { content: 'mine' }, headers: alice.headers });
  assert.equal(post.status, 201);
  assert.deepEqual([post.body.authorId, post.body.authorType], [alice.id, 'USER']);

  const comments = `/posts/${post.body.id}/comments`;
  assert.equal((await call('POST', comments, { body: asAlice })).status, 401);
  assert.equal((await call('POST', comments, { body: asAlice, headers: mallory.headers })).status, 403);
  assert.equal((await call('POST', comments, { body: asAlice, headers: alice.headers })).status, 201);
});

test('likes can only be added and removed by their owner', async () => {
  const alice = await member('alice');
  const mallory = await member('mallory');
  const post = await call('POST', '/posts', { body: { content: 'x' }, headers: alice.headers });
  const like = `/posts/${post.body.id}/like`;

  assert.equal((await call('POST', like, { body: { userName: 'alice' } })).status, 401);
  assert.equal((await call('POST', like, { body: { userName: 'alice' }, headers: mallory.headers })).status, 403);
  assert.equal((await call('POST', like, { body: { userName: 'alice' }, headers: alice.headers })).status, 201);
  assert.equal((await call('DELETE', `${like}/alice`)).status, 401);
  assert.equal((await call('DELETE', `${like}/alice`, { headers: mallory.headers })).status, 403);
  assert.equal((await call('GET', `${like}/count`)).body.likeCount, 1);
  assert.equal((await call('DELETE', `${like}/alice`, { headers: alice.headers })).status, 204);
});

test('notifications are visible to and flushed by their owner only', async () => {
  const alice = await member('alice');
  const mallory = await member('mallory');
  await redis.rpush(`user:${alice.id}:pending_notifs`, 'private');
  const own = `/notifications/pending/${alice.id}`;

  assert.equal((await call('GET', own)).status, 401);
  assert.equal((await call('GET', own, { headers: mallory.headers })).status, 403);
  assert.deepEqual((await call('GET', '/notifications/pending', { headers: mallory.headers })).body.userIds, []);
  assert.equal((await call('POST', `/notifications/flush/${alice.id}`, { headers: mallory.headers })).status, 403);
  assert.equal((await call('POST', '/notifications/flush', { headers: mallory.headers })).status, 200);

  assert.deepEqual((await call('GET', own, { headers: alice.headers })).body.notifications, ['private']);
  assert.deepEqual((await call('GET', '/notifications/pending', { headers: alice.headers })).body.userIds, [alice.id]);
  await call('POST', '/notifications/flush', { headers: alice.headers });
  assert.deepEqual((await call('GET', own, { headers: alice.headers })).body.notifications, []);
});

test('password hashes are never returned', async () => {
  await call('POST', '/auth/register', { body: account });
  const res = await call('GET', '/users');
  assert.equal(res.body.length, 1);
  assert.equal('password' in res.body[0], false);
  assert.ok((await User.findOne({ username: 'victim' })).password);
});

test('health reports a lost database', async () => {
  const up = await call('GET', '/health');
  assert.equal(up.status, 200);
  assert.deepEqual(up.body.subsystems, { api: 'HEALTHY', database: 'CONNECTED', cache: 'CONNECTED' });

  await mongoose.disconnect();
  const down = await call('GET', '/health');
  assert.equal(down.status, 503);
  assert.equal(down.body.status, 'DOWN');
  assert.equal(down.body.subsystems.database, 'DISCONNECTED');
  assert.equal(down.body.subsystems.cache, 'CONNECTED');
});
