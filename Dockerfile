# Sandbox SDK base image (must match the installed @cloudflare/sandbox version).
FROM docker.io/cloudflare/sandbox:0.12.1

# --- Build-time TLS trust (corporate proxy only) -----------------------------
# When building behind a TLS-inspecting proxy (e.g. Cloudflare Zero Trust /
# WARP), the build container must trust the proxy CA so `npm ci` can reach the
# registry. This only affects the local build; at runtime on Cloudflare's edge
# there is no interception, and an extra trusted CA is harmless/additive.
COPY container/cf-zero-trust.crt /usr/local/share/ca-certificates/cf-zero-trust.crt
RUN update-ca-certificates || true
ENV NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/cf-zero-trust.crt

# --- Pre-bake the EmDash template + dependencies (the "snapshot") -------------
# Installing dependencies here, once, at image-build time means spinning up a
# brand-new site at request time NEVER runs `npm install`. New sites are created
# by hard-linking this prepared node_modules tree (see prepare-site.sh).
COPY container/emdash-template /opt/emdash-template
WORKDIR /opt/emdash-template
RUN npm ci --no-audit --no-fund \
    || npm install --no-audit --no-fund

# Helper that materialises a per-site directory from the snapshot.
COPY container/prepare-site.sh /opt/prepare-site.sh
RUN chmod +x /opt/prepare-site.sh

# EmDash dev server port (needed for `wrangler dev` local port exposure).
EXPOSE 4321

# Each provisioned site lives under /workspace/<site-id>.
WORKDIR /workspace

# NOTE: do not set CMD/ENTRYPOINT — the Sandbox base image provides its own.
