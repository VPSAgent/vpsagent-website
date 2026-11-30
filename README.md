# VPSAgent Website

Official static marketing website for **VPSAgent** ("Give your AI agent a $5 VPS, safely.").

## Files

- `index.html` — Marketing page sections, interactive 4-tab sidebar dashboard preview, MCP client workbench, zero-root pipeline, live action gate, and a "Star on GitHub" section (plus star prompts in the nav, hero, closing CTA, and footer)
- `styles.css` — H4 White-on-Black monochrome architectural theme (`#0B0B0B` + `#FFFFFF`) with self-hosted `@font-face` rules and responsive layout
- `main.js` — Dashboard approval demo (with audit log entry), ARIA tabs helper, MCP snippet switcher with a "your dashboard domain" personaliser (saved in `localStorage`), action gate simulator, per-mode install terminal, mobile section menu, active-section nav highlighting, and copy helpers with screen-reader announcements
- `404.html` — Not-found page served by Caddy for any missing path
- `robots.txt`, `sitemap.xml` — Crawling hints for `https://vpsagent.sgdev.es/`
- `fonts/` — Self-hosted IBM Plex Sans (one variable `wght` 100–700 file), IBM Plex Mono 400/500, and Saira Semi Condensed 600 WOFF2 subsets plus OFL license texts
- `favicon.svg` & `icons/` — Pixel-V brand mark (large halftone + small lattice) and supported AI MCP client logos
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
