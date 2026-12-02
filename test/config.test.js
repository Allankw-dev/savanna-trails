const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { resolveJwtSecret, resolveAdminPassword } = require('../server/config');

const ROOT = path.join(__dirname, '..');
const STRONG_SECRET = 'f3a9c1d27b8e4056a1d9c3e7b2f48a60d5e1c97b3a2f804d6e5b1c9a7d3f2e80';
const STRONG_PASSWORD = 'k7Qp-9xLm2VzRt4w';
const PROD = { NODE_ENV: 'production' };
const quiet = () => {};

function envExample() {
  const values = {};
  for (const line of fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (match) values[match[1]] = match[2];
  }
  return values;
}

// ---- JWT secret -------------------------------------------------------------------------
test('production refuses to start without a JWT secret', () => {
  assert.throws(() => resolveJwtSecret({ ...PROD }, quiet), /JWT_SECRET is not set/);
});

test('production refuses a short JWT secret', () => {
  assert.throws(() => resolveJwtSecret({ ...PROD, JWT_SECRET: 'short-secret' }, quiet), /shorter than 32/);
});

test('production refuses the placeholder value from .env.example', () => {
  const example = envExample().JWT_SECRET;
  assert.ok(example, '.env.example should define JWT_SECRET');
  assert.throws(() => resolveJwtSecret({ ...PROD, JWT_SECRET: example }, quiet), /JWT_SECRET/);
});

test('production accepts a strong JWT secret unchanged', () => {
  assert.equal(resolveJwtSecret({ ...PROD, JWT_SECRET: STRONG_SECRET }, quiet), STRONG_SECRET);
});

test('outside production a missing secret becomes a random one, never a fixed default', () => {
  const warnings = [];
  const a = resolveJwtSecret({}, (m) => warnings.push(m));
  const b = resolveJwtSecret({}, quiet);
  assert.notEqual(a, b);
  assert.ok(a.length >= 32);
  assert.equal(warnings.length, 1);
});

test('outside production the .env.example placeholder is ignored, so it can never sign sessions', () => {
  const example = envExample().JWT_SECRET;
  const used = resolveJwtSecret({ NODE_ENV: 'development', JWT_SECRET: example }, quiet);
  assert.notEqual(used, example);
});

test('a missing NODE_ENV on a misconfigured deploy still cannot be forged with a known secret', () => {
  const example = envExample().JWT_SECRET;
  assert.notEqual(resolveJwtSecret({ JWT_SECRET: example }, quiet), example);
});

test('outside production a strong secret is used as given', () => {
  assert.equal(resolveJwtSecret({ JWT_SECRET: STRONG_SECRET }, quiet), STRONG_SECRET);
});

// ---- admin password ---------------------------------------------------------------------
test('production refuses to seed without ADMIN_PASSWORD', () => {
  assert.throws(() => resolveAdminPassword({ ...PROD }, quiet), /ADMIN_PASSWORD is not set/);
});

test('production refuses weak or placeholder admin passwords', () => {
  for (const weak of ['short1', 'admin12345678', 'password1234567', envExample().ADMIN_PASSWORD]) {
    assert.throws(() => resolveAdminPassword({ ...PROD, ADMIN_PASSWORD: weak }, quiet), /ADMIN_PASSWORD/, String(weak).length + ' chars');
  }
});

test('production accepts a strong admin password', () => {
  assert.deepEqual(resolveAdminPassword({ ...PROD, ADMIN_PASSWORD: STRONG_PASSWORD }, quiet), { password: STRONG_PASSWORD, generated: false });
});

test('outside production a missing or placeholder password is replaced by a random one', () => {
  const missing = resolveAdminPassword({}, quiet);
  const placeholder = resolveAdminPassword({ ADMIN_PASSWORD: envExample().ADMIN_PASSWORD }, quiet);
  for (const result of [missing, placeholder]) {
    assert.equal(result.generated, true);
    assert.ok(result.password.length >= 16);
  }
  assert.notEqual(missing.password, placeholder.password);
  assert.notEqual(placeholder.password, envExample().ADMIN_PASSWORD);
});

// ---- guard against the old pattern coming back ------------------------------------------
test('no hardcoded fallback for JWT_SECRET or ADMIN_PASSWORD remains in the source', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server', 'server.js'), 'utf8');
  const seed = fs.readFileSync(path.join(ROOT, 'server', 'seed.js'), 'utf8');
  assert.doesNotMatch(server, /JWT_SECRET\s*(\|\||\?\?)/);
  assert.doesNotMatch(seed, /ADMIN_PASSWORD\s*(\|\||\?\?)/);
});
