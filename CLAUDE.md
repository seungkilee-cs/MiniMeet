# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MiniMeet is a multi-user real-time video chat application with text chat, video calling, and room management. It uses a **mesh WebRTC topology** where peers connect directly to each other; the server only handles signaling.

## Monorepo Structure

```
MiniMeet/
├── minimeet-server/    # NestJS backend (port 3001)
├── minimeet-client/    # React frontend (port 3000 in dev)
├── docker-compose.yml  # MySQL, MongoDB, Redis, Elasticsearch
└── dev_script.sh       # Docker lifecycle manager
```

## Commands

### Infrastructure (run from repo root)
```bash
./dev_script.sh start    # Start all Docker services
./dev_script.sh stop     # Stop all services
./dev_script.sh clean    # Remove all data (destructive)
./dev_script.sh show     # Show status
```

### Backend (`minimeet-server/`)
```bash
npm run start:dev        # Dev server with hot reload
npm run build            # Compile TypeScript
npm run test             # Jest unit tests
npm run test:e2e         # End-to-end tests
npm run test:cov         # Coverage report
npm run lint             # ESLint with auto-fix
npm run format           # Prettier formatting
```

### Frontend (`minimeet-client/`)
```bash
npm start                # Dev server (port 3000)
npm run build            # Production build
npm test                 # Jest tests
```

## Backend Architecture (NestJS)

Each feature is a self-contained NestJS module with controller, service, entity, and DTOs:

- **auth/** — JWT generation, `WsAuthGuard` that validates JWT on WebSocket handshake
- **users/** — User entity, CRUD via TypeORM (MySQL)
- **rooms/** — Room entity, participant tracking
- **messages/** — Message entity, persistence + async Elasticsearch indexing
- **video/** — `VideoGateway` (Socket.IO): the central real-time hub handling chat events and WebRTC signaling
- **search/** — Elasticsearch integration for message full-text search
- **analytics/** — Event tracking via MongoDB
- **common/** — Redis client provider, socket-to-user mapping, session management

**Data stores:**
- MySQL (TypeORM) — users, rooms, messages
- Redis — sessions, active room user sets, socket→userId mapping
- MongoDB — analytics events
- Elasticsearch — message full-text index

## Frontend Architecture (React)

- **`App.tsx`** — Root state (token, userId, roomId, participants). Passes callbacks down.
- **`services/api.ts`** — Axios REST client, injects JWT from localStorage
- **`services/socket.ts`** — Socket.IO singleton with event emitters/listeners
- **`hooks/useWebRTCMesh.ts`** — Core WebRTC logic: creates `RTCPeerConnection` per participant, manages SDP offer/answer exchange and ICE candidates
- **`hooks/useWebRTC.ts`** — Media utilities
- Components are in `components/`; styling in `App.css` and `style/` with a synthwave aesthetic

## Key Data Flows

**Authentication:**
1. Client calls `GET /auth/token/:userId` → receives JWT
2. Client connects Socket.IO with token in auth payload
3. `WsAuthGuard` validates token on every WebSocket event

**WebRTC Mesh Call:**
1. Initiating user calls `startMeshCall()` (in `useWebRTCMesh.ts`)
2. For each participant, creates `RTCPeerConnection`, generates SDP offer
3. Emits `webrtc-offer` via Socket.IO → server routes to target via Redis socket mapping
4. Target answers, ICE candidates exchanged — direct P2P streams established

**Chat Message:**
1. Client emits `sendMessage` via Socket.IO
2. `VideoGateway` persists to MySQL, triggers async Elasticsearch indexing
3. Broadcasts `newMessage` event to all room members

## Environment Setup

Copy `minimeet-server/.env.example` to `minimeet-server/.env`. Required vars:

| Variable | Notes |
|---|---|
| `DB_HOST/PORT/USERNAME/PASSWORD/NAME` | MySQL (Docker default: localhost:3306) |
| `JWT_SECRET` | Min 32 chars — use `openssl rand -base64 32` |
| `REDIS_HOST/PORT` | Default: localhost:6379 |
| `MONGODB_URI` | Default: mongodb://localhost:27017/minimeet |
| `ELASTICSEARCH_URL` | Default: http://localhost:9200 |

`SESSION_SECRET` is optional; falls back to `JWT_SECRET`.

## Port Reference

| Service | Port |
|---|---|
| Backend API + WS | 3001 |
| Frontend (dev) | 3000 |
| MySQL | 3306 |
| MongoDB | 27017 |
| Redis | 6379 |
| Elasticsearch | 9200 |
