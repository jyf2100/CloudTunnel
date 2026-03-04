// src/auth/token.js
const crypto = require('crypto');

class TokenManager {
  constructor(options = {}) {
    this.tokenLength = options.tokenLength || 8;
    this.expireMinutes = options.expireMinutes || 60;
    this.token = null;
    this.expiresAt = null;
  }

  generate() {
    this.token = crypto.randomBytes(Math.ceil(this.tokenLength / 2))
      .toString('hex')
      .slice(0, this.tokenLength);
    this.expiresAt = this.expireMinutes > 0
      ? Date.now() + this.expireMinutes * 60 * 1000
      : null;
    return this.token;
  }

  verify(inputToken) {
    if (!this.token) return { valid: false, reason: 'no_token' };
    if (this.token !== inputToken) return { valid: false, reason: 'mismatch' };
    if (this.expiresAt && Date.now() > this.expiresAt) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true };
  }

  get() {
    return { token: this.token, expiresAt: this.expiresAt };
  }

  refresh() {
    return this.generate();
  }
}

module.exports = { TokenManager };
