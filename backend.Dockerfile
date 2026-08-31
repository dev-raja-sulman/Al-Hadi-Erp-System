# ------------------------------------
# Stage 1: Build the Backend
# ------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install native dependencies required for bcrypt and Prisma
RUN apk add --no-cache python3 make g++ openssl

# 1. Copy backend package files
COPY backend/package*.json ./backend/
COPY backend/tsconfig.json ./backend/

# 2. Copy the shared Prisma schema from root
COPY prisma/ ./prisma/

# 3. Install dependencies in backend
WORKDIR /app/backend
RUN npm ci

# 4. Generate Prisma client (requires schema)
# Since the schema is in /app/prisma, we point Prisma there
ENV PRISMA_SCHEMA_DISABLE_ADVISORY_WARNING=1
RUN npx prisma generate --schema=../prisma/schema.prisma

# 5. Copy backend source code and build TypeScript
COPY backend/src/ ./src/
RUN npm run build

# ------------------------------------
# Stage 2: Production Runtime
# ------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

# Install openssl for Prisma
RUN apk add --no-cache openssl

# Set production environment
ENV NODE_ENV=production

# Copy production dependencies (we could run npm ci --only=production in a separate stage, but we'll do it here)
COPY backend/package*.json ./backend/
WORKDIR /app/backend
RUN npm ci --only=production

# Copy compiled backend code from builder
COPY --from=builder /app/backend/dist ./dist

# Copy generated Prisma Client from builder
COPY --from=builder /app/backend/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/backend/node_modules/.prisma ./node_modules/.prisma

# Expose backend port
EXPOSE 3001

# Start the application
CMD ["node", "dist/server.js"]
