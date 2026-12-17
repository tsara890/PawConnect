FROM node:22-alpine
WORKDIR /app
COPY logging/package.json ./
RUN npm install --omit=dev
COPY logging/server.js logging/openapi.json broker.js ./
EXPOSE 8007
CMD ["npm", "start"]
