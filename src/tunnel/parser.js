// src/tunnel/parser.js
const TUNNEL_URL_REGEX = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;

function parseTunnelUrl(output) {
  const match = output.match(TUNNEL_URL_REGEX);
  return match ? match[0] : null;
}

module.exports = { parseTunnelUrl };
