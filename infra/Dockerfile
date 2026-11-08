# O que é: receita da imagem de produção.
# Onde é usado: docker-compose.prod.yml e o CI.

# Etapa 1: instala as dependências.
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Etapa 2: compila o sistema e os scripts.
FROM node:24-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm run build:scripts

# Etapa 3: imagem final, só com o necessário para rodar.
FROM node:24-slim AS producao
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/dist-scripts ./dist-scripts
COPY --from=build /app/src/lib/db/migrations ./src/lib/db/migrations
USER node
EXPOSE 3000
CMD ["node", "server.js"]
