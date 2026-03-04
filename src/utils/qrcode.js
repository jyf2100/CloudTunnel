// src/utils/qrcode.js
const qrcode = require('qrcode-terminal');

function printQRCode(text) {
  return new Promise((resolve) => {
    qrcode.generate(text, { small: true }, (qr) => {
      console.log(qr);
      resolve();
    });
  });
}

module.exports = { printQRCode };
