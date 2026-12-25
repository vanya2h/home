FROM node:22-alpine AS development-dependencies-env
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml /app/
WORKDIR /app
# --ignore-scripts skips the root "prepare" script (husky), which is irrelevant
# in Docker and fails outside a git checkout / in --prod installs.
RUN pnpm install --frozen-lockfile --ignore-scripts

# The licensed fonts are not in this public repo, so they come from a private Railway bucket.
# The bucket's read-only credentials are declared in this stage only: nothing but the font files
# is copied out of it, so the credentials stay out of the final image.
FROM node:22-alpine AS fonts-env
RUN apk add --no-cache curl
COPY scripts/download-fonts.sh scripts/suisse-intl.sha256 /scripts/
ARG FONTS_BUCKET
ARG FONTS_ENDPOINT
ARG FONTS_REGION
ARG FONTS_ACCESS_KEY_ID
ARG FONTS_SECRET_ACCESS_KEY
RUN /scripts/download-fonts.sh /fonts/suisse-intl

FROM node:22-alpine AS build-env
RUN corepack enable pnpm
COPY . /app/
COPY --from=fonts-env /fonts /app/public/fonts
COPY --from=development-dependencies-env /app/node_modules /app/node_modules
WORKDIR /app
# VITE_* vars are inlined at build time, so they must be available inside the
# Docker build. Railway passes service variables as build args for declared ARGs.
ARG VITE_GA
ENV VITE_GA=$VITE_GA
RUN pnpm run build

FROM node:22-alpine AS production-dependencies-env
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml /app/
WORKDIR /app
RUN pnpm install --frozen-lockfile --prod --ignore-scripts

FROM node:22-alpine
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml server.ts /app/
COPY --from=production-dependencies-env /app/node_modules /app/node_modules
COPY --from=build-env /app/build /app/build
WORKDIR /app
CMD ["pnpm", "run", "start"]