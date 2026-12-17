FROM node:22-alpine
WORKDIR /app
COPY visit/package.json ./
RUN npm install --omit=dev
COPY visit/server.js visit/openapi.json broker.js logger.js ./
EXPOSE 8006
CMD ["npm", "start"]
