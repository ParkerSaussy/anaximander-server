const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const dotenv = require('dotenv');
const { initializeAWSSecrets } = require('../lib/awsInit');

test('loads the root environment file independently of the working directory', async (t) => {
  const originalEnvironment = process.env.IS_ENVIRONMENT;
  const originalCwd = process.cwd();
  t.after(() => {
    process.chdir(originalCwd);
    if (originalEnvironment === undefined) {
      delete process.env.IS_ENVIRONMENT;
    } else {
      process.env.IS_ENVIRONMENT = originalEnvironment;
    }
  });
  delete process.env.IS_ENVIRONMENT;
  process.chdir(__dirname);

  const config = t.mock.method(dotenv, 'config', () => ({ parsed: {} }));
  await initializeAWSSecrets();
  assert.equal(config.mock.calls.length, 1);
  assert.equal(config.mock.calls[0].arguments[0].path, path.resolve(__dirname, '../.env'));
});

test('surfaces environment-file loading errors', async (t) => {
  const originalEnvironment = process.env.IS_ENVIRONMENT;
  t.after(() => {
    if (originalEnvironment === undefined) {
      delete process.env.IS_ENVIRONMENT;
    } else {
      process.env.IS_ENVIRONMENT = originalEnvironment;
    }
  });
  delete process.env.IS_ENVIRONMENT;

  const error = new Error('Environment file could not be read');
  t.mock.method(dotenv, 'config', () => ({ error }));
  await assert.rejects(initializeAWSSecrets(), (actual) => actual === error);
});
