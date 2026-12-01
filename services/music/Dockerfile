FROM node:20-alpine
WORKDIR /app

# install deps first so this layer is cached until package.json changes
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY src ./src

ENV NODE_ENV=production
ENV PORT=3002
EXPOSE 3002
RUN mkdir -p /data/audio && chown -R node:node /data/audio
USER node

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://localhost:${PORT}/health || exit 1

CMD ["node", "src/index.js"]
