FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js openapi.json ./
EXPOSE 8004
CMD ["npm", "start"]
