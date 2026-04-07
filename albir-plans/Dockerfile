FROM node:20-alpine
WORKDIR /app
COPY api/package*.json ./api/
RUN cd api && npm install --production
COPY api/ ./api/
COPY frontend/ ./frontend/
RUN mkdir -p api/uploads
WORKDIR /app/api
EXPOSE 3000
CMD ["npm", "start"]
