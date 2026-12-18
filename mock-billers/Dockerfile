FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY index.js server.js ./
COPY lib ./lib
COPY billers ./billers
USER node
EXPOSE 4000 4001 4002 4003
CMD ["node", "server.js"]
