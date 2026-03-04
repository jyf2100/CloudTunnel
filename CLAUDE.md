# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This project is a tool for exposing local web services to the internet via Cloudflare tunnels. Key features:
- Maps local web services to publicly accessible URLs through Cloudflare
- Generates unique tokens on each restart for security
- Enables remote access to local development environments

## Architecture

This tool likely interfaces with Cloudflare Tunnel (cloudflared) to create secure tunnels. Key components:

1. **Tunnel Manager** - Handles cloudflared lifecycle (start/stop/restart)
2. **Token Generator** - Creates unique, cryptographically secure tokens per session
3. **Proxy/Router** - Routes incoming requests to appropriate local services
4. **Configuration Store** - Manages tunnel settings and service mappings

## Tech Stack Notes

Cloudflare Tunnel uses:
- `cloudflared` CLI binary for tunnel creation
- Quick tunnels: `cloudflared tunnel --url http://localhost:PORT` for ephemeral URLs
- Named tunnels: Require Cloudflare account, more persistent

For token-based access control, consider:
- Cloudflare Access policies for authentication
- Custom token validation middleware

## Development Commands

(To be populated as the project develops)

## Cloudflare Tunnel References

- Quick tunnels generate random URLs like `https://random-name.trycloudflare.com`
- Named tunnels require: `cloudflared tunnel create <NAME>`
- Tunnel credentials stored in `~/.cloudflared/`
- API token scopes needed: `Account.Cloudflare Tunnel:Edit`, `Zone.DNS:Edit`
