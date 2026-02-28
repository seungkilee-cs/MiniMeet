# AGENTS.md — MiniMeet

> Guidance for AI agents and human contributors working in this repository.

## Project Overview

MiniMeet is a **multi-user real-time video chat application** built as a monorepo with two sub-projects:

| Sub-project | Path | Stack |
|---|---|---|
| **Backend** | `minimeet-server/` | NestJS 11, TypeScript, TypeORM (MySQL), Mongoose (MongoDB), Redis, Elasticsearch, Socket.IO, JWT |
| **Frontend** | `minimeet-client/` | React 19, TypeScript, Socket.IO Client, WebRTC, CSS3, Axios, MUI |

The application provides text chat, WebRTC peer-to-peer video calling (mesh topology), room management, admin tooling, search, and analytics.

---

## Repository Layout

```
minimeet/
├── minimeet-server/       # NestJS backend
│   └── src/
│       ├── auth/          # JWT auth, WebSocket auth guard, Redis sessions
│       ├── users/         # User CRUD (TypeORM / MySQL)
│       ├── rooms/         # Room CRUD + participant management
│       ├── messages/      # Message CRUD + Elasticsearch indexing
│       ├── video/         # Socket.IO gateway — signaling, chat, WebRTC
│       ├── webrtc/        # WebRTC DTOs
│       ├── search/        # Elasticsearch full-text search
│       ├── analytics/     # MongoDB-backed analytics events + call metrics
│       ├── common/        # Redis client provider, session & socket-mapping services
│       ├── config/        # Joi env-var validation
│       └── protos/        # Protobuf definitions (auth, rooms — future gRPC)
├── minimeet-client/       # React frontend
│   └── src/
│       ├── components/    # 15 TSX components (Auth, Chat, Video, Admin, Search, etc.)
│       ├── hooks/         # useWebRTC.ts, useWebRTCMesh.ts
│       ├── services/      # api.ts (Axios), socket.ts (Socket.IO)
│       ├── types/         # message.types.ts
│       └── style/         # 12 CSS stylesheets (Synthwave theme system)
├── _scripts/              # Shell scripts for dev lifecycle
├── _screenshots/          # UI screenshots by milestone
├── dev_log/               # Historical dev summaries (gitignored)
├── docs/                  # Project documentation
├── docker-compose.yml     # MySQL 8, MongoDB 6, Redis 7, Elasticsearch 8.8
└── README.md              # Comprehensive project documentation
```

---

## Getting Started

### Prerequisites
- Node.js 16+, npm
- Docker & Docker Compose (for infrastructure services)

### Quick Start
```bash
# 1. Start infrastructure
docker-compose up -d         # MySQL, MongoDB, Redis, Elasticsearch

# 2. Backend
cd minimeet-server
cp .env.example .env         # Edit credentials as needed
npm install
npm run start:dev            # http://localhost:3001

# 3. Frontend
cd ../minimeet-client
npm install
npm run dev                  # http://localhost:3000
```

### Environment Variables
All required env vars are documented in `minimeet-server/.env.example`. The Joi validation schema in `src/config/env.validation.ts` enforces required values at startup — the server will not boot with missing config.

---

## Architecture Notes

### Data Stores
| Store | Purpose |
|---|---|
| **MySQL** (TypeORM) | Users, Rooms, Messages, Room–User join table |
| **MongoDB** (Mongoose) | Analytics events, Call quality metrics |
| **Redis** | JWT session management, Socket-to-user mapping |
| **Elasticsearch** | Full-text search for messages, users, rooms |

### Real-Time Communication
- **Socket.IO Gateway** (`video/video.gateway.ts`): The central hub handling room join/leave, chat messaging, WebRTC signaling (offer/answer/ICE), and participant tracking. Secured by `WsAuthGuard` which validates JWT + Redis session on every event.
- **WebRTC**: Mesh topology for P2P video. Frontend hooks (`useWebRTC`, `useWebRTCMesh`) manage `RTCPeerConnection` lifecycle.

### Authentication Flow
1. Client requests JWT via `POST /auth/token/:userId`
2. Server creates Redis-backed session + signs JWT
3. Client passes JWT to Socket.IO's `auth.token` handshake field
4. `WsAuthGuard` verifies JWT signature + Redis session on each WebSocket event

---

## Code Conventions

- **Backend**: NestJS modular architecture — each domain is a module with controller, service, entity/schema, and DTOs. Use `class-validator` decorators for DTO validation.
- **Frontend**: Functional React components with hooks. `ApiClient` class (singleton) wraps Axios; `SocketService` class (singleton) wraps Socket.IO.
- **Styling**: Vanilla CSS with CSS custom properties. Theme system (`ThemeSystem.css`) supports dark/light modes with a synthwave aesthetic.
- **Logging**: Use NestJS `Logger` (not `console.log`) on the backend.
- **TypeScript**: Strict types preferred. Avoid `any` — use proper interfaces.
- **Testing**: Jest on both server (unit + e2e) and client (React Testing Library).

---

## Key Commands

| Command | Location | Description |
|---|---|---|
| `npm run start:dev` | `minimeet-server/` | Start backend in watch mode |
| `npm run dev` | `minimeet-client/` | Start frontend dev server |
| `npm test` | either | Run tests |
| `npm run build` | either | Production build |
| `npm run lint` | `minimeet-server/` | ESLint with auto-fix |
| `npm run format` | `minimeet-server/` | Prettier formatting |
| `docker-compose up -d` | root | Start infrastructure services |

---

## Important Caveats

1. **TypeORM `synchronize: true`** is active in non-production environments — schema changes auto-apply. **Never enable in production.**
2. **No password hashing**: The current auth system issues JWTs based on user ID alone, without password verification. This is intentional for the dev/demo stage.
3. **Monolithic Gateway**: `video.gateway.ts` (~786 lines) handles chat, rooms, and WebRTC signaling in one file. See `docs/suggested_improvements.md` for refactoring suggestions.
4. **Backup files**: `App.css.backup`, `App.css.old`, `App.tsx.backup`, `App.tsx.temp` exist in the client `src/` — these are not used and should be cleaned up.
5. **Protobuf**: `.proto` files exist but gRPC is not yet integrated into the runtime services.
