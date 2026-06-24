# WfP deployer container: runs wrangler to provision EmDash sites into the
# dispatch namespace. The EmDash bundle is pre-baked (built once); creating a
# site is deploy-only — no per-site build or npm install.
FROM docker.io/cloudflare/sandbox:0.12.1

# Build-time TLS trust for a corporate proxy (Cloudflare Zero Trust). Only needed
# to `npm i -g wrangler` behind the proxy; harmless at runtime.
COPY wfp/deployer/cf-zero-trust.crt /usr/local/share/ca-certificates/cf-zero-trust.crt
RUN update-ca-certificates || true
ENV NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/cf-zero-trust.crt

RUN npm i -g wrangler@4 --no-audit --no-fund

# Pre-baked EmDash bundle (identical for every site; multitenancy is per-site
# bindings + data).
COPY wfp/deployer/emdash/dist /opt/emdash/dist
COPY wfp/deployer/provision-container.sh /opt/provision.sh
RUN chmod +x /opt/provision.sh

WORKDIR /workspace
# No CMD/ENTRYPOINT — the Sandbox base image provides its own.
