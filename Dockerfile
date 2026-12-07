# CamFinSight web UI as a self-contained demo: no backend, sample data (DEMO_MODE=1).
# docker build -t camfinsight . && docker run -p 3000:3000 camfinsight
FROM node:24-alpine
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.15.0
WORKDIR /app
COPY . .
# Needed at build time too: the sign-in and sign-up pages are prerendered with the demo choices in them
ENV DEMO_MODE=1
RUN pnpm install --frozen-lockfile && pnpm exec next build && chown -R node:node /app
USER node
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
