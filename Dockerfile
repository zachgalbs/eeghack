# One container for a host such as Railway: the API on port 8790, and the Doorstep app in front of
# it on $PORT. Only the app is public; it forwards /backend/* to the API.
FROM node:24-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY doorstep/package.json doorstep/package-lock.json doorstep/
RUN cd doorstep && npm ci

COPY . .
RUN cd doorstep && npm run build

ENV NODE_ENV=production
CMD ["bash", "scripts/start-hosted.sh"]
