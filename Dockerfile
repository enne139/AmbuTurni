# Immagine della versione web: build Flutter multi-stage + backend Go
# (backend/, elenco condiviso ospedali), serviti insieme da nginx — un solo
# container, nginx fa da reverse proxy su /api/ verso il backend. Vedi
# .github/workflows/build-web.yml per come viene costruita e pubblicata.
# Dal 2026-12-10 alla radice c'è la riscrittura in React (react/); la
# versione Flutter resta per un po' su /v1/, e /v2/ (dove stava React)
# rimanda alla radice (vedi nginx.conf).

# Stage 1: build della web app. Stessa immagine e versione pinnata di
# .github/workflows/build-android.yml (Flutter/SDK preinstallati, build
# riproducibili — aggiornarla a mano quando si aggiorna Flutter in locale).
FROM ghcr.io/cirruslabs/flutter:3.44.0 AS build-web
WORKDIR /app
COPY . .
# I binari SQLite WASM non sono versionati (vedi .gitignore): vanno
# rigenerati a ogni build, come in locale dopo un clone pulito.
# Servita su /v1/ (--base-href) e senza manifest: resta raggiungibile per
# esportare i dati, ma non si installa; l'app installata dal sito è React.
RUN flutter pub get \
    && dart run sqflite_common_ffi_web:setup \
    && flutter build web --release --base-href /v1/ \
    && rm build/web/manifest.json

# Stage 2: build del backend Go, binario statico (CGO_ENABLED=0: nessuna
# libc richiesta nell'immagine finale, che non ha un toolchain Go).
FROM golang:1.25-alpine AS build-backend
WORKDIR /app/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/. .
RUN CGO_ENABLED=0 go build -o /ambuturni-backend .

# Stage 3: build della riscrittura React (react/), servita alla radice.
# Node pinnato sulla major LTS, come golang e nginx: le patch arrivano a ogni
# build, il cambio di major si fa a mano. `npm ci` usa le versioni esatte di
# package-lock.json, come pubspec.lock per Flutter.
FROM node:26-alpine AS build-react
WORKDIR /app/react
COPY react/package.json react/package-lock.json ./
RUN npm ci
COPY react/. .
# La versione dell'app React è quella di pubspec.yaml (vite.config.ts la
# legge da ../pubspec.yaml): una sola versione per Flutter e React.
COPY pubspec.yaml /app/pubspec.yaml
RUN npm run build

# Stage 4: nginx (file statici React e Flutter + reverse proxy) e il binario del
# backend, avviati insieme da docker-entrypoint.sh. Niente toolchain
# Flutter/Go nell'immagine finale.
# nginx pinnato sul ramo stable (1.30), come golang:1.25-alpine sopra: le
# patch di sicurezza 1.30.x arrivano da sole a ogni build, ma un cambio di
# ramo non entra mai di nascosto (nginx:alpine seguiva la mainline). Da
# portare a mano al nuovo ramo stable quando esce (ogni anno, in primavera).
FROM nginx:1.30-alpine
COPY --from=build-react /app/react/dist /usr/share/nginx/html
COPY --from=build-web /app/build/web /usr/share/nginx/html/v1
COPY --from=build-backend /ambuturni-backend /app/backend/ambuturni-backend
COPY --from=build-backend /app/backend/public /app/backend/public
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh
EXPOSE 80
# Configurazione del backend (DATABASE_URL, JWT_SECRET, ADMIN_USERNAME/
# PASSWORD...) passata come variabili d'ambiente al container in produzione,
# vedi backend/.env.example per l'elenco — qui non ci sono default sensati
# per DATABASE_URL: senza, il backend fallisce l'avvio (non l'immagine nginx,
# che serve comunque i file statici: vedi docker-entrypoint.sh).
ENTRYPOINT ["/docker-entrypoint.sh"]
