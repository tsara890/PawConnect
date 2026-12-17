FROM node:22-alpine
WORKDIR /app
COPY animal/package.json ./
RUN npm install --omit=dev
COPY animal/server.js animal/openapi.json broker.js logger.js ./
EXPOSE 8001
CMD ["npm", "start"]
