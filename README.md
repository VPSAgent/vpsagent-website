# VPSAgent Website

Official static marketing website for **VPSAgent** ("Give your AI agent a $5 VPS, safely.").

## Files

- `index.html` — The whole page: the building hero, visitor pass explorer, several-servers street, sample dashboard, isolation drawing, example prompts, MCP client snippets, installation, and links. The illustrations are inline SVG so CSS and `main.js` can animate them
- `styles.css` — Design tokens, layout, the hero animation, and reduced-motion support
- `main.js` — Mobile navigation, ARIA tabs, the shared demo request, pass rules, isolation highlights, MCP snippets with a locally stored dashboard domain, install commands, and clipboard helpers
- `404.html` — Not-found page served by Caddy for any missing path
- `robots.txt`, `sitemap.xml` — Crawling hints for `https://vpsagent.sgdev.es/`
- `fonts/` — The page uses self-hosted Familjen Grotesk (headings), Geist (text) and IBM Plex Mono 400 (code) WOFF2 subsets. OFL licenses are included.
- `favicon.svg` — Building-face mark on a green tile
- `icons/` — Building-face brand mark (window eyes, door mouth), MCP logo, and supported client logos
- `share.jpg` — 1200×630 Open Graph social preview card
- `Dockerfile`, `Caddyfile.container`, `docker-compose.yml` — Static Caddy container (port `8080`) with a strict Content-Security-Policy and other security headers, cache rules, a 404 handler, and a container healthcheck

The design follows the product's own metaphor: the server is an apartment building, apps are locked apartments, and agents carry visitor passes.

- `body[data-demo]` (`pending`, `approved`, `rejected`) drives the hero animation. Elements with `data-when` show only in the states they list, in both the hero and the sample dashboard.
- The `PASSES` table in `main.js` mirrors the scope table in the main repo's `docs/02-architecture-and-security.md`. Update it, and the tool count on the page, when the product changes.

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
