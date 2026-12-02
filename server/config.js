// Secret handling that fails safe.
//
// The server must never end up signing admin sessions with a secret that is public (committed in
// the repository, or copied unchanged from .env.example), and the seed script must never create an
// admin account with a known default password.
//
//   production (NODE_ENV=production): required settings that are missing, short or placeholders
//                                      make startup/seeding fail with a clear message.
//   anywhere else:                     a missing or placeholder value is replaced by a random one
//                                      (sessions then reset on restart), never by a fixed default.
const crypto = require('crypto');

const MIN_JWT_SECRET_LENGTH = 32;
const MIN_ADMIN_PASSWORD_LENGTH = 12;

// Words that show a value was copied from an example/template rather than chosen.
const PLACEHOLDER = /change|replace|example|placeholder|insecure|default|your[-_ ]?(secret|password|key)|^admin|^password|^secret/i;

const isProduction = (env) => env.NODE_ENV === 'production';
const randomSecret = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

function jwtSecretProblem(value) {
  if (!value) return 'is not set';
  if (value.length < MIN_JWT_SECRET_LENGTH) return `is shorter than ${MIN_JWT_SECRET_LENGTH} characters`;
  if (PLACEHOLDER.test(value)) return 'looks like a placeholder from .env.example';
  return null;
}

function adminPasswordProblem(value, minLength) {
  if (!value) return 'is not set';
  if (value.length < minLength) return `is shorter than ${minLength} characters`;
  if (PLACEHOLDER.test(value)) return 'looks like a placeholder from .env.example';
  return null;
}

function resolveJwtSecret(env = process.env, warn = console.warn) {
  const problem = jwtSecretProblem(env.JWT_SECRET);
  if (!problem) return env.JWT_SECRET;

  if (isProduction(env)) {
    throw new Error(
      `JWT_SECRET ${problem}. Set a long random value, e.g. ` +
      '`node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"`.'
    );
  }
  warn(`Warning: JWT_SECRET ${problem}. Using a random secret for this run; admin logins reset when the server restarts.`);
  return randomSecret();
}

// Returns { password, generated }. A generated password is only ever created outside production.
function resolveAdminPassword(env = process.env, warn = console.warn) {
  const production = isProduction(env);
  const problem = adminPasswordProblem(env.ADMIN_PASSWORD, production ? MIN_ADMIN_PASSWORD_LENGTH : 8);
  if (!problem) return { password: env.ADMIN_PASSWORD, generated: false };

  if (production) {
    throw new Error(`ADMIN_PASSWORD ${problem}. Set a strong password (at least ${MIN_ADMIN_PASSWORD_LENGTH} characters) before seeding.`);
  }
  warn(`Warning: ADMIN_PASSWORD ${problem}. Generating a random admin password for this database.`);
  return { password: crypto.randomBytes(12).toString('base64url'), generated: true };
}

module.exports = { resolveJwtSecret, resolveAdminPassword, jwtSecretProblem, adminPasswordProblem };
