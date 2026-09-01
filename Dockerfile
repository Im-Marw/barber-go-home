FROM node:20-alpine

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Install dependencies first (better layer caching)
COPY --chown=appuser:appgroup package*.json ./
RUN npm install --omit=dev

COPY --chown=appuser:appgroup . .
USER appuser

ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "src/server.js"]
