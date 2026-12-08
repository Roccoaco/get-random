# Open World + Get Random, served by nginx. Your PDFs and 3D zip are mounted at runtime
# (see docker-compose.yml), built into the world when the container starts, and rebuilt when they change.
FROM nginx:1.27-alpine
RUN apk add --no-cache python3 poppler-utils
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/entrypoint.sh /entrypoint.sh
COPY . /usr/share/nginx/html
RUN chmod +x /entrypoint.sh && rm -rf /usr/share/nginx/html/deploy /usr/share/nginx/html/Dockerfile
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/world/data/world.json >/dev/null || exit 1
ENTRYPOINT ["/entrypoint.sh"]
