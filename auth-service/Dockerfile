FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 3001

# Ne pas exécuter l'application en tant qu'administrateur (root)
USER node

CMD ["node", "app.js"]