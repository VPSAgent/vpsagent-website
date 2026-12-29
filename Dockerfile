FROM caddy:2-alpine

COPY Caddyfile.container /etc/caddy/Caddyfile
COPY index.html 404.html styles.css main.js favicon.svg share.jpg still.webp robots.txt sitemap.xml /srv/
COPY icons/ /srv/icons/
COPY fonts/ /srv/fonts/
COPY vendor/ /srv/vendor/
COPY world/ /srv/world/

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
