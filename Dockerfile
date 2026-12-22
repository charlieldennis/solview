FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY server.js login.html ./
COPY public ./public
EXPOSE 8080
USER node
CMD ["node","server.js"]
