# --- build -------------------------------------------------------------
FROM node:20-alpine AS build

WORKDIR /app

# npm ci needs the lockfile and installs exactly what it pins. Kept in its own
# layer so editing a component doesn't reinstall three.js.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite inlines env vars at build time, so the API origin is a build argument
# rather than a runtime one. Override it to point an image at a real backend:
#   docker compose build --build-arg VITE_API_BASE=https://api.example.com/api
ARG VITE_API_BASE=http://localhost:5000/api
ENV VITE_API_BASE=$VITE_API_BASE

RUN npm run build

# --- runtime -----------------------------------------------------------
FROM nginx:1.27-alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

# nginx:alpine already ships a non-root-capable setup and its own entrypoint;
# no CMD override needed.
