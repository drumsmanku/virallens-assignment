FROM node:20-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY apps/api/package.json ./package.json
RUN npm install

COPY apps/api/prisma ./prisma
COPY apps/api/tsconfig.json ./tsconfig.json
COPY apps/api/src ./src

RUN npx prisma generate && npm run build

RUN mkdir -p /data/uploads

ENV UPLOAD_DIR=/data/uploads
EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
