FROM node:22-alpine
WORKDIR /app
COPY medical/package.json ./
RUN npm install --omit=dev
COPY medical/server.js medical/openapi.json broker.js logger.js ./
EXPOSE 8002
CMD ["npm", "start"]
