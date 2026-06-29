# MiniMeet server

NestJS backend for MiniMeet HTTP APIs, authenticated Socket.IO events, WebRTC
signaling, persistence, search, and analytics.

## Responsibilities

- Issue JWT tokens and store Redis-backed sessions.
- Serve user, room, message, search, and analytics HTTP routes.
- Guard WebSocket events with JWT auth.
- Encode/decode Protocol Buffer Socket.IO frames.
- Persist users, rooms, and messages in MySQL through TypeORM.
- Track active room users and user-to-socket mappings in Redis.
- Store analytics events and call metrics in MongoDB.
- Query Elasticsearch for search endpoints.

## Key files

| Path | Purpose |
| --- | --- |
| `src/main.ts` | Nest bootstrap, CORS, global validation pipe. |
| `src/app.module.ts` | Config, MySQL, MongoDB, and feature module wiring. |
| `src/config/env.validation.ts` | Joi environment validation. |
| `src/auth/` | JWT generation, Redis session integration, WebSocket auth guard. |
| `src/users/`, `src/rooms/`, `src/messages/` | TypeORM-backed domain modules. |
| `src/video/video.gateway.ts` | Socket.IO room/chat/WebRTC gateway. |
| `src/common/proto/proto-codec.ts` | Server-side protobuf encode/decode helpers. |
| `src/common/services/session.service.ts` | Redis token session lifecycle. |
| `src/common/services/socket-mapping.service.ts` | Redis userId-to-socketId mapping for targeted signaling. |
| `src/generated/` | Generated ts-proto files. Do not edit by hand. |

## Environment

Create `.env` from the example:

```bash
cp .env.example .env
```

Required local values:

```bash
NODE_ENV=development
PORT=3001
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=password
DB_NAME=minimeet
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production-min-32-chars
JWT_EXPIRES_IN=24h
REDIS_HOST=localhost
REDIS_PORT=6379
MONGODB_URI=mongodb://localhost:27017/minimeet
ELASTICSEARCH_URL=http://localhost:9200
```

`JWT_SECRET` must be at least 32 characters. In production, set
`NODE_ENV=production` and `CORS_ORIGINS` to a comma-separated allowlist.

## Commands

```bash
npm install
npm run start:dev
npm run build
npm run start:prod
npm run test
npm run test:e2e
npm run lint
```

`npm run lint` is configured with `--fix`, so it can modify files.

## API and realtime docs

- HTTP routes: [`../docs/API.md`](../docs/API.md)
- Socket.IO and WebRTC: [`../docs/REALTIME.md`](../docs/REALTIME.md)
- Architecture and storage boundaries: [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md)
