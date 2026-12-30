/**
 * Runs the tests against a throwaway MongoDB, never the one in .env: the integration suite deletes all data.
 * Redis must be running. It uses database 9 unless TEST_REDIS_URL says otherwise, and that database is cleared.
 * Usage: node tests/run.js [test files]
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';

const testsIn = (dir) => readdirSync(dir).filter((f) => f.endsWith('.test.js')).map((f) => `${dir}/${f}`);
const requested = process.argv.slice(2);
const files = requested.length ? requested : [...testsIn('tests'), ...testsIn('tests/unit')];

const mongo = await MongoMemoryServer.create();
const child = spawn(process.execPath, ['--test', '--test-concurrency=1', ...files], {
  stdio: 'inherit',
  env: {
    ...process.env,
    MONGODB_URI: mongo.getUri('guardrails_test'),
    REDIS_URL: process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6379/9',
    // Empty values stop dotenv from filling these in from .env.
    UPSTASH_REDIS_REST_URL: '',
    UPSTASH_REDIS_REST_TOKEN: '',
    JWT_SECRET: 'test-only-secret'
  }
});
child.on('exit', async (code) => {
  await mongo.stop();
  process.exit(code ?? 1);
});
