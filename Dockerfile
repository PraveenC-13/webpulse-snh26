FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
COPY packages/webpulse/package.json ./packages/webpulse/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY apps/bench/package.json ./apps/bench/
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["npm", "start"]
