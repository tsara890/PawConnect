FROM node:22-alpine
WORKDIR /app
COPY user/package.json ./
RUN npm install --omit=dev
COPY user/server.js user/openapi.json broker.js logger.js ./
EXPOSE 8004
CMD ["npm", "start"]
