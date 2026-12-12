# VPSAgent Website

Official static marketing website for **VPSAgent** ("Give your AI agent a $5 VPS, safely.").

## Files

- `index.html` — Interactive deployment request, four-tab dashboard, MCP client shortcuts and workbench, approval simulator, isolation details, installation, and GitHub links
- `styles.css` — Graphite and lime theme with self-hosted fonts, responsive layout, and reduced-motion support
- `main.js` — Shared hero and dashboard demo state (including app counts and audit history), ARIA tabs, MCP snippets with a local dashboard domain preference, action gate simulator, installation modes, mobile navigation, and clipboard helpers
- `404.html` — Not-found page served by Caddy for any missing path
- `robots.txt`, `sitemap.xml` — Crawling hints for `https://vpsagent.sgdev.es/`
- `fonts/` — The page uses self-hosted Geist variable and IBM Plex Mono 400/500 WOFF2 subsets. OFL licenses are included.
- `icons/` — Shared solid V brand mark and favicon, MCP logo, and supported client logos
- `share.jpg` — 1200×630 Open Graph social preview card
- `Dockerfile`, `Caddyfile.container`, `docker-compose.yml` — Static Caddy container (port `8080`) with a strict Content-Security-Policy and other security headers, cache rules, a 404 handler, and a container healthcheck

Canonical, Open Graph, and sitemap URLs point at `https://vpsagent.sgdev.es/`. Update them in `index.html`, `robots.txt`, and `sitemap.xml` if the site moves.

The page has no inline scripts (apart from the JSON-LD data block, which CSP does not execute), so keep new behaviour in `main.js` or the `script-src 'self'` policy will block it.

## Preview Locally

Run any local static file server inside this directory:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy With Docker / VPSAgent

```bash
docker compose up -d --build
```
