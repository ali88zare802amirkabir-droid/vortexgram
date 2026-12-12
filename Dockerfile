FROM node:20-slim

ENV NODE_ENV=production

WORKDIR /app

# argon2 (and any other native addon) falls back to a source build when no
# prebuilt binary matches the runtime: the slim image has no compiler, so
# `npm install` died in node-gyp ("Could not find any Python installation")
# and the Render build failed with exit 1. Install the toolchain first.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3000

CMD ["node", "server.js"]