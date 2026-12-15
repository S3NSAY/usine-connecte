# Image du simulateur d'automate Modbus TCP (pour le développement et la démo)
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY index.js ./

# 502 = port standard du Modbus TCP
EXPOSE 502

CMD ["node", "index.js"]
