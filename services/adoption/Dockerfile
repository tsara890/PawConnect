FROM node:22-alpine
WORKDIR /app
COPY adoption/package.json ./
RUN npm install --omit=dev
COPY adoption/server.js adoption/openapi.json broker.js logger.js ./
EXPOSE 8005
CMD ["npm", "start"]
