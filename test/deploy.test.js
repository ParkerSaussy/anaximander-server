const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const deployScript = path.resolve(__dirname, '../.github/scripts/deploy.sh');

function runDeploy(t, { npmExit = 0, migrateExit = 0, curlExit = 0 } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'anaximander-deploy-test-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const bin = path.join(home, 'bin');
  const base = path.join(home, 'anaximander-server');
  const release = path.join(base, 'releases', 'test-1');
  const log = path.join(home, 'calls');
  fs.mkdirSync(bin);
  fs.mkdirSync(release, { recursive: true });
  fs.writeFileSync(path.join(base, '.env'), 'DB_USER=test\nDB_KEY=test\nDB_HOST=localhost\nDB_PORT=5432\nDB_NAME=test\nPORT=4321\n');
  for (const [command, exitCode] of Object.entries({ npm: npmExit, pm2: 0, curl: curlExit, sleep: 0 })) {
    fs.writeFileSync(path.join(bin, command), `#!/bin/sh\nprintf '%s\\n' "${command} $*" >> "$TEST_LOG"\nexit ${exitCode}\n`, { mode: 0o755 });
  }
  fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\nprintf '%s\\n' "npm $*" >> "$TEST_LOG"\nif [ "$1" = run ]; then exit ${migrateExit}; fi\nexit ${npmExit}\n`, { mode: 0o755 });
  const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, TEST_LOG: log };
  delete env.DATABASE_URL;
  delete env.PORT;
  for (const key of ['DB_USER', 'DB_KEY', 'DB_HOST', 'DB_PORT', 'DB_NAME']) {
    delete env[key];
  }
  const result = spawnSync('bash', [deployScript, 'test-1'], { env, encoding: 'utf8' });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  return { base, release, result, calls };
}

test('installs, activates, starts and checks a release before saving PM2', (t) => {
  const { base, release, result, calls } = runDeploy(t);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readlinkSync(path.join(base, 'current')), release);
  assert.match(calls, /npm ci --omit=dev/);
  assert.match(calls, /npm run migrate/);
  assert.match(calls, /pm2 startOrRestart .*ecosystem\.config\.cjs --update-env/);
  assert.match(calls, /curl .*http:\/\/127\.0\.0\.1:4321\/health/);
  assert.match(calls, /pm2 save/);
  assert.ok(calls.indexOf('curl ') < calls.indexOf('pm2 save'));
  assert.ok(calls.indexOf('npm run migrate') < calls.indexOf('pm2 startOrRestart'));
});

test('does not activate a release when migration fails', (t) => {
  const { base, result, calls } = runDeploy(t, { migrateExit: 1 });
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(base, 'current')), false);
  assert.doesNotMatch(calls, /pm2 /);
});

test('does not activate a release when dependency installation fails', (t) => {
  const { base, result, calls } = runDeploy(t, { npmExit: 1 });
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(base, 'current')), false);
  assert.doesNotMatch(calls, /pm2 /);
});

test('fails without saving PM2 when the health check fails', (t) => {
  const { result, calls } = runDeploy(t, { curlExit: 1 });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Health check failed/);
  assert.doesNotMatch(calls, /pm2 save/);
});
