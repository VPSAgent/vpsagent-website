# VPSAgent Website

Official static marketing website for **VPSAgent**, staged as a monster movie: your AI agent is a giant monster, and your $5 server is the private island you give it.

There is no build step. Everything is plain HTML, CSS and ES modules, and every file is self-hosted.

## The metaphor

| In the film | In the product |
| --- | --- |
| The monster (one costume per client) | The AI agent: Claude Code, Codex, Cursor, Antigravity, OpenCode, any MCP client |
| The island, the archipelago | One server, several servers |
| The big red button | Approvals |
| The fence | Visitor passes (scopes) |
| The glass domes | Isolated containers |
| The capped volcano | Root on the host |
| The helicopter | You |

## Files

- `index.html`: all copy and controls. Each `data-shot` section is one camera shot.
- `styles.css`: page styles. Layers from back to front: sky, title lettering, 3D canvas, panels.
- `main.js`: forms, tabs, MCP snippets, clipboard. It works without WebGL and tells the world what happened with `world.set({ ... })`.
- `world/index.js`: camera shots (`SHOTS`), sky colours (`MOODS`), story beats and the render loop.
- `world/ink.js`: the printed look. Halftone shading, ink outlines and a small modelling kit.
- `world/monster.js`: rig, poses, costumes (`LOOKS`) and plasma breath. The mesh is `world/monster.bin`.
- `world/island.js`: islands, apps, domes, props and the sea shader.
- `world/sound.js`: synthesised sound effects, off until the visitor turns them on.
- `vendor/three.js`: three.js 0.187.0, reduced to the exports listed in `vendor/three.entry.js`.
- `still.webp`: shown instead of the 3D world when WebGL is unavailable. `share.jpg` is the social card.
- `tools/sculpt.py`: regenerates the monster mesh. `tools/lettering.py`: regenerates the warped titles.
- `fonts/`: Dela Gothic One and Archivo, with their OFL licences.
- `Dockerfile`, `Caddyfile.container`, `docker-compose.yml`: static Caddy container on port `8080` with a strict Content-Security-Policy, cache rules, a 404 page and a healthcheck.

## Keeping it correct

- The `PASSES` table in `main.js` mirrors the scope table in the main repo's `docs/02-architecture-and-security.md`. Update it, and the tool count on the page, when the product changes.
- The Content-Security-Policy blocks inline scripts, so keep new behaviour in `.js` files.
- X and other sites cache the social card by address. When `share.jpg` changes, change the `?v=` on its URL in `index.html` too.
- New top-level files must be added to the `COPY` lines in `Dockerfile`.
- Canonical, Open Graph and sitemap URLs point at `https://vpsagent.sgdev.es/`. Update `index.html`, `robots.txt` and `sitemap.xml` if the site moves.
- `prefers-reduced-motion` turns off camera shake, scroll easing and most idle movement.

## Preview locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`. Add `?still` to stop the clock and step the world by hand with `__world.step(seconds)`, which is useful for screenshots.

To rebuild the trimmed three.js:

```bash
npm install --no-save three@0.187.0 esbuild
npx esbuild vendor/three.entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=vendor/three.js
```

## Deploy with Docker / VPSAgent

```bash
docker compose up -d --build
```
