# Image du backend : API REST Express + lecture des automates en Modbus TCP
FROM node:22-alpine

WORKDIR /app

# 1. Les dépendances d'abord : Docker garde cette étape en cache
#    tant que package.json / package-lock.json ne changent pas
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 2. Le code source
COPY src ./src

ENV NODE_ENV=production
EXPOSE 3000

# On n'exécute pas l'application en administrateur (bonne pratique de sécurité)
USER node

CMD ["node", "src/server.js"]
