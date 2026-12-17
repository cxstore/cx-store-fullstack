FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
RUN mkdir -p storage/files public/uploads/previews
EXPOSE 3000
CMD ["npm", "start"]
