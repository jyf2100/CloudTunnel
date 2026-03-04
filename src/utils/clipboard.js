// src/utils/clipboard.js
const clipboardy = require('clipboardy');

function copyToClipboard(text) {
  try {
    clipboardy.writeSync(text);
    return true;
  } catch {
    return false;
  }
}

module.exports = { copyToClipboard };
