FROM docker:29-cli AS docker-cli

FROM ghcr.io/openclaw/openclaw:latest
USER root
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
RUN npm install -g @anthropic-ai/claude-code
RUN mkdir -p /home/node/.openclaw/workspace/intake \
             /home/node/.openclaw/workspace/quote \
             /home/node/.openclaw/workspace/qc \
             /home/node/.openclaw/workspace/router \
             /home/node/.openclaw/workspace/advisor \
             /home/node/.openclaw/workspace/qualifier \
             /home/node/.openclaw/workspace/handoff
USER node
