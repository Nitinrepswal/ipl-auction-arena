FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json* ./
COPY server/package.json server/package-lock.json* ./server/
COPY client/package.json client/package-lock.json* ./client/

RUN npm install && npm --prefix server install --omit=dev && npm --prefix client install

COPY server ./server
COPY client ./client

RUN npm --prefix client run build

ENV NODE_ENV=production
ENV PORT=5001
ENV USE_IN_MEMORY_DB=true

EXPOSE 5001

CMD ["npm", "start"]
