FROM ghcr.io/openclaw/openclaw:latest
USER root
RUN npm install -g @anthropic-ai/claude-code
RUN mkdir -p /home/node/.openclaw/workspace/intake \
             /home/node/.openclaw/workspace/quote \
             /home/node/.openclaw/workspace/qc \
             /home/node/.openclaw/workspace/router \
             /home/node/.openclaw/workspace/advisor \
             /home/node/.openclaw/workspace/qualifier \
             /home/node/.openclaw/workspace/handoff
USER node
