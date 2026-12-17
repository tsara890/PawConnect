FROM node:22-alpine
WORKDIR /app
COPY shelter/package.json ./
RUN npm install --omit=dev
COPY shelter/server.js shelter/openapi.json broker.js logger.js ./
EXPOSE 8003
CMD ["npm", "start"]
