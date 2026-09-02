const Session = require('../models/Session');
const { generateOpaqueToken, sha256 } = require('../utils/crypto');

const SESSION_TTL_DAYS = parseInt(process.env.SESSION_TTL_DAYS, 10) || 30;

/**
 * Creates a new persistent session for a user and returns the RAW token
 * (only ever handed to the caller once, to be set as the cookie value).
 * The database only ever stores a SHA-256 hash of it.
 */
async function createSession({ userId, sessionVersion, userAgent, ip }) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await Session.create({
    user: userId,
    tokenHash,
    sessionVersion,
    userAgent: userAgent || null,
    ip: ip || null,
    expiresAt,
  });

  return { rawToken, expiresAt };
}

/**
 * Looks up a session by its raw cookie token. Returns null if not
 * found, revoked, or expired (TTL index also cleans these up, but we
 * don't rely on TTL timing for correctness — we check expiresAt here too).
 */
async function findValidSessionByRawToken(rawToken) {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);

  const session = await Session.findOne({
    tokenHash,
    revoked: false,
    expiresAt: { $gt: new Date() },
  });

  return session;
}

async function revokeSessionByRawToken(rawToken) {
  if (!rawToken) return;
  const tokenHash = sha256(rawToken);
  await Session.updateOne(
    { tokenHash },
    { $set: { revoked: true, revokedAt: new Date() } }
  );
}

/**
 * Revokes every session belonging to a user (e.g. on password reset).
 * Combined with bumping User.sessionVersion, this covers both sessions
 * still in this collection and any that a stale sessionVersion read
 * might otherwise let slip through.
 */
async function revokeAllSessionsForUser(userId) {
  await Session.updateMany(
    { user: userId, revoked: false },
    { $set: { revoked: true, revokedAt: new Date() } }
  );
}

module.exports = {
  createSession,
  findValidSessionByRawToken,
  revokeSessionByRawToken,
  revokeAllSessionsForUser,
};
