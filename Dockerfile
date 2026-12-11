# Two build stages on the runtime's base image and digest, so the Node that
# installs node_modules is the one that runs it. --ignore-scripts: nothing
# almanac uses needs an install script (the one a dev dependency asks for is
# denied in package.json's allowScripts).

# The dashboard's two browser files: Scalar's API reference and Pico's
# stylesheet are dev dependencies, so Scalar's thousand packages stay out of
# the image; only these files ship, served from /assets instead of a CDN.
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS assets
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund \
    && mkdir /assets \
    && cp node_modules/@scalar/api-reference/dist/browser/standalone.js /assets/scalar.js \
    && cp node_modules/@picocss/pico/css/pico.min.css /assets/pico.min.css

# Exactly the runtime dependencies package-lock.json pins
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5
# The CI pipeline adds org.opencontainers.image.source and .revision; the
# release tags are a changelog and build nothing, so no .version.
LABEL org.opencontainers.image.title="almanac" \
      org.opencontainers.image.description="Calendar feeds and an API for the sky and the year at one place, as seen with plain eyes" \
      org.opencontainers.image.licenses="MIT"
# The package managers are never used at run time, and the image policy
# forbids them: removing them keeps their CVEs out too. The distribution's
# security fixes published since the base image was built come last.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
    && apk upgrade --no-cache \
    && install -d -o 1000 -g 1000 /data
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=assets /assets ./assets
COPY package.json ./
COPY src/ src/
# PORT: where the server listens; Cloud Run and most container runtimes set
# it. NO_COLOR: plain log lines (Cloud Run shows terminal colour codes raw).
# Nothing is written at run time but the dashboard's settings, to a volume at
# $ALMANAC_DATA (/data is ready for one), so the root filesystem can be read-only.
ENV NODE_ENV=production PORT=8080 NO_COLOR=1
# The base image's "node" account, uid and gid 1000
USER 1000:1000
EXPOSE 8080
ENTRYPOINT ["node", "src/main.ts"]
