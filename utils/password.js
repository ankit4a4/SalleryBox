const bcrypt = require('bcrypt');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 12;

async function hash(plainText) {
  return bcrypt.hash(plainText, SALT_ROUNDS);
}

async function compare(plainText, hashed) {
  if (!hashed) return false;
  return bcrypt.compare(plainText, hashed);
}

module.exports = { hash, compare };
