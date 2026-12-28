FROM node:20.11.1-alpine AS base

WORKDIR /home/node/app

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

FROM base AS production

ENV NODE_PATH=./build

RUN npm run build
