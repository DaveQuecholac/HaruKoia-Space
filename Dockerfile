# syntax=docker/dockerfile:1

# Empaqueta **un** proceso de Node de este monorepo. Cuál, lo decide `APP`.
#
# Pensado para **Docker + Coolify** (servidor Makino Hara):
#
#   - Build pack: Dockerfile
#   - Build Arg: APP=orchestrator
#   - Ports Exposes: 8080
#   - Dominio con HTTPS (Coolify termina el TLS)
#   - Healthcheck: GET /health  (también va en la imagen)
#
# Añadir otra variante no cuesta un archivo nuevo:
#
#   docker build --build-arg APP=orchestrator -t harukoia-orquestador .
#   docker build --build-arg APP=web \
#     --build-arg VITE_ORQUESTADOR_URL=wss://orquestador.harukoia.makinohara.sys.iokoia.com \
#     --build-arg VITE_HOST_URL=https://host.harukoia.local.iokoia.dev \
#     -t harukoia-web .
#
# El orquestador y el host no tienen etapa de construcción: Node ejecuta el
# TypeScript quitándole los tipos. Por eso Node ≥ 23.6 es un requisito real.
# Se fija 24. La web sí: Vite produce `apps/web/dist` y `main.ts` lo sirve.
# Esas dos variables se hornean en el build; no viven en un `.env` de la imagen.

FROM node:24-slim

# Por defecto el orquestador: es lo que Coolify despliega en el checkpoint 2.
# Si Coolify no inyecta el build arg, la imagen igual arranca bien.
ARG APP=orchestrator
ENV APP=${APP}

WORKDIR /motor

# curl: Coolify (y el HEALTHCHECK de la imagen) lo usan para /health.
# git y openssh: el host en modo global clona y hace push.
# dbus y gnome-keyring: el secret-service donde vive la identidad de la sala.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates curl dbus-x11 git gnome-keyring openssh-client \
  && rm -rf /var/lib/apt/lists/*

COPY . .

# corepack toma la versión de pnpm del campo `packageManager` de la raíz.
#
# `pnpm install` deja los paquetes internos como enlaces hacia
# `/motor/packages/*`, fuera de `node_modules`. Esa es la condición para que
# Node les quite los tipos. **No** usar `pnpm deploy`: los copiaría adentro
# y el proceso fallaría al arrancar.
#
# La web necesita Vite, que es devDependency, y un `vite build`. El resto
# se queda en `--prod`.
RUN corepack enable \
  && if [ "$APP" = "web" ]; then pnpm install --frozen-lockfile; \
     else pnpm install --frozen-lockfile --prod; fi

ARG VITE_ORQUESTADOR_URL
ARG VITE_HOST_URL
ARG VITE_TLDRAW_LICENSE_KEY
ENV VITE_ORQUESTADOR_URL=${VITE_ORQUESTADOR_URL}
ENV VITE_HOST_URL=${VITE_HOST_URL}
ENV VITE_TLDRAW_LICENSE_KEY=${VITE_TLDRAW_LICENSE_KEY}

RUN if [ "$APP" = "web" ]; then pnpm --filter @harukoia/web build; fi

# El proceso corre como `node`. El clon de la sala global, el SQLite y el
# keyring viven en /motor/data.
RUN mkdir -p /motor/data \
  && chown -R node:node /motor/data \
  && chmod 755 scripts/entrar-contenedor.sh

ENV HOST=0.0.0.0
ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl --fail "http://127.0.0.1:${PORT}/health" || exit 1

USER node

CMD ["/motor/scripts/entrar-contenedor.sh"]
