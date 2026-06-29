# MiniMeet

MiniMeet is a small-team video meeting app built with React, NestJS,
Socket.IO, WebRTC, Redis, MySQL, MongoDB, Elasticsearch, and shared Protocol
Buffer wire schemas.

The current product shape is a calls-first room experience: users enter a
user/display name and room, preview camera/microphone in a green room, join a live stage,
start a mesh WebRTC call, and use the side drawer for members and chat.

![Dark Theme](./_screenshots/5.1.Synth/synth_dark.png)
![Light Theme](./_screenshots/5.1.Synth/synth_light.png)

## Documentation

| Document | Purpose |
| --- | --- |
| [Development setup](./docs/DEVELOPMENT.md) | Local prerequisites, environment variables, install, run, test, and codegen commands. |
| [Architecture](./docs/ARCHITECTURE.md) | Client/server modules, storage boundaries, request flow, and runtime topology. |
| [API reference](./docs/API.md) | HTTP endpoints, request shapes, response notes, and auth/session behavior. |
| [Realtime protocol](./docs/REALTIME.md) | Socket.IO events, Protocol Buffer payloads, WebRTC signaling, and TURN/STUN notes. |
| [Operations](./docs/OPERATIONS.md) | Docker services, production settings, security checklist, and troubleshooting. |
| [Protocol Buffers](./proto/README.md) | Schema layout, Buf/ts-proto generation, and schema evolution rules. |

Package-level notes are also available in
[`minimeet-client/README.md`](./minimeet-client/README.md) and
[`minimeet-server/README.md`](./minimeet-server/README.md).

## Implemented features

- Calls-first React shell with lobby, green-room media preview, room rail,
  video stage, member drawer, chat drawer, admin panel, and dark/light synth
  theme.
- JWT-backed HTTP and WebSocket authentication with Redis-backed token sessions.
- Socket.IO realtime room membership, chat, participant updates, and WebRTC
  signaling.
- Binary Protocol Buffer frames for chat, room, and signaling Socket.IO events.
- Mesh WebRTC calls with per-peer connection state, active-speaker highlight,
  tile pinning, local mic/camera toggles, and guarded ICE restart attempts.
- MySQL persistence for users, rooms, and messages through TypeORM.
- MongoDB analytics collections for activity events and call metrics.
- Elasticsearch-backed search helpers for messages, users, and rooms.
- Docker Compose support for MySQL, MongoDB, Redis, and Elasticsearch.

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Create React App/react-scripts, Socket.IO client, WebRTC APIs, MUI/Emotion, CSS modules/stylesheets |
| Backend | NestJS 11, TypeScript 5, Socket.IO gateway, TypeORM, Mongoose, JWT, class-validator/Joi config validation |
| Storage/runtime | MySQL 8, Redis 7, MongoDB 6, Elasticsearch 8 |
| Wire format | Protocol Buffers in `proto/`, Buf, ts-proto, `@bufbuild/protobuf` runtime |
| Tooling | npm, Jest, ESLint, Prettier, Docker Compose |

## Repository layout

```text
.
├── README.md                     # Project overview and docs index
├── README.ko.md                  # Korean overview
├── docs/                         # Maintainer and developer documentation
├── proto/                        # Shared protobuf schemas and schema docs
├── buf.yaml / buf.gen.yaml       # Buf workspace and ts-proto generation config
├── docker-compose.yml            # Local service dependencies
├── _scripts/                     # Local service helper scripts
├── minimeet-client/              # React client
│   └── src/
│       ├── components/           # Lobby, green room, video, chat, admin UI
│       ├── hooks/                # WebRTC mesh hook
│       ├── services/             # REST, Socket.IO, protobuf codec wrappers
│       ├── generated/            # Generated protobuf TypeScript (do not edit)
│       └── style/                # App and theme styles
└── minimeet-server/              # NestJS API and realtime server
    └── src/
        ├── auth/                 # JWT tokens and Redis sessions
        ├── users/                # User CRUD
        ├── rooms/                # Room CRUD and participants
        ├── messages/             # Message persistence/history
        ├── video/                # Socket.IO gateway and WebRTC signaling
        ├── analytics/            # MongoDB analytics/call metrics
        ├── search/               # Elasticsearch search helpers
        ├── common/               # Redis, sessions, socket mapping, protobuf codec
        └── generated/            # Generated protobuf TypeScript (do not edit)
```

## Quick start

### 1. Install dependencies

```bash
# shared protobuf tooling
npm install

# backend
cd minimeet-server
npm install

# frontend
cd ../minimeet-client
npm install
```

### 2. Start local infrastructure

```bash
# from repo root
docker-compose up -d mysql mongodb redis elasticsearch
```

The Compose file exposes MySQL `3306`, MongoDB `27017`, Redis `6379`, and
Elasticsearch `9200` on localhost.

### 3. Configure backend environment

```bash
cp minimeet-server/.env.example minimeet-server/.env
```

For local Docker services, the example values are already aligned with the
Compose defaults. `JWT_SECRET` must be at least 32 characters because startup
validation enforces that minimum.

### 4. Run backend and frontend

```bash
# terminal 1
cd minimeet-server
npm run start:dev

# terminal 2
cd minimeet-client
npm start
```

Open <http://localhost:3000>. The API and Socket.IO server default to
<http://localhost:3001>.

## Common commands

```bash
# protobuf generation/lint from repo root
npm run proto:gen
npm run proto:lint

# backend checks
cd minimeet-server
npm run build
npm run test
npm run test:e2e

# frontend checks
cd minimeet-client
npm run build
CI=true npm test -- --watchAll=false
```

## Runtime configuration

### Backend (`minimeet-server/.env`)

| Variable | Purpose | Local default/example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode. Production tightens CORS and disables TypeORM sync. | `development` |
| `PORT` | HTTP and Socket.IO port. | `3001` |
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | MySQL connection for TypeORM entities. | `localhost`, `3306`, `root`, `password`, `minimeet` |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | JWT signing and display expiration. Secret must be 32+ chars. | see `.env.example`, `24h` |
| `REDIS_HOST`, `REDIS_PORT` | Redis sessions, room membership, and user-to-socket maps. | `localhost`, `6379` |
| `SESSION_SECRET` | Optional independent session secret. | unset |
| `MONGODB_URI` | Analytics/event document store. | `mongodb://localhost:27017/minimeet` |
| `ELASTICSEARCH_URL` | Search backend URL. | `http://localhost:9200` |
| `CORS_ORIGINS` | Comma-separated production allowlist. | unset in local dev |

### Frontend (`minimeet-client/.env.local`, optional)

| Variable | Purpose | Default |
| --- | --- | --- |
| `REACT_APP_API_URL` | REST API base URL. | `http://localhost:3001` |
| `REACT_APP_SOCKET_URL` | Socket.IO base URL. | `http://localhost:3001` |
| `REACT_APP_TURN_URL` | Optional TURN URL for difficult NAT traversal. | unset |
| `REACT_APP_TURN_USERNAME` | TURN username. | unset |
| `REACT_APP_TURN_CREDENTIAL` | TURN credential/password. | unset |

STUN-only WebRTC works for many local and normal NAT scenarios, but peers behind
symmetric NAT generally require a TURN relay.

## User flow

1. Enter a user/display name and room name in the lobby. The current backend token endpoint expects this value to resolve to an existing user ID, so seed/create a user first when running against a fresh database.
2. Preview camera/microphone in the green room and choose initial mic/camera
   state.
3. Join the Socket.IO room. The backend creates the room on first join when
   needed and broadcasts participants.
4. Press **Start Call** once another participant is present.
5. The WebRTC mesh hook requests local media, creates peer connections for the
   other room members, and exchanges offers/answers/ICE candidates through the
   protobuf-backed Socket.IO gateway.
6. Use the drawer for members/chat, pin a tile, toggle mic/camera, or leave the
   room from the rail.

## Protocol Buffers

Realtime Socket.IO traffic uses binary protobuf payloads defined in `proto/`.
The root `npm run proto:gen` command regenerates both
`minimeet-client/src/generated/` and `minimeet-server/src/generated/`.
Generated files are committed for reproducible builds but should never be
edited by hand.

See [proto/README.md](./proto/README.md) and
[docs/REALTIME.md](./docs/REALTIME.md) before changing event payloads.

## PR/branch note

This repository currently has phase branches that stack on top of `master`:
`phase-0-proto-foundations` through `phase-5-docs`. If reviewing the work as a
series, target each phase branch at the previous phase branch so each PR stays
small and reviewable.
