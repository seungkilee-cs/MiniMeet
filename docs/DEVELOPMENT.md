# Development setup

## Prerequisites

- Node.js 18+ recommended. The server uses NestJS 11 and TypeScript 5; the
  client is a Create React App/react-scripts project using React 19.
- npm.
- Docker Desktop or a compatible Docker Compose runtime for MySQL, MongoDB,
  Redis, and Elasticsearch.
- A browser with WebRTC support.

## Install

```bash
# repo root: protobuf tooling
npm install

# backend
cd minimeet-server
npm install

# frontend
cd ../minimeet-client
npm install
```

## Local services

```bash
# from repo root
docker-compose up -d mysql mongodb redis elasticsearch

docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Services exposed by `docker-compose.yml`:

| Service | Container | Port | Used for |
| --- | --- | --- | --- |
| MySQL 8 | `minimeet-mysql` | `3306` | TypeORM entities: users, rooms, messages |
| MongoDB 6 | `minimeet-mongo` | `27017` | Analytics events and call metrics |
| Redis 7 | `minimeet-redis` | `6379` | JWT session records, room presence, socket mapping |
| Elasticsearch 8 | `minimeet-elasticsearch` | `9200` | Message/user/room search helpers |

## Backend environment

Create `minimeet-server/.env`:

```bash
cp minimeet-server/.env.example minimeet-server/.env
```

Important details:

- `JWT_SECRET` must be at least 32 characters. Startup validation fails fast
  when it is shorter or missing.
- `DB_*` names are the active server variables. Older `DATABASE_*` examples are
  not used by `src/app.module.ts`.
- `NODE_ENV=production` disables TypeORM `synchronize` and requires explicit
  CORS allowlisting with `CORS_ORIGINS`.
- `SESSION_SECRET` is optional; Redis session management is keyed by JWT tokens.

## Frontend environment

Create `minimeet-client/.env.local` only when overriding defaults:

```bash
REACT_APP_API_URL=http://localhost:3001
REACT_APP_SOCKET_URL=http://localhost:3001

# Optional TURN relay for non-local networks or symmetric NAT
REACT_APP_TURN_URL=turn:turn.example.com:3478
REACT_APP_TURN_USERNAME=turn_user
REACT_APP_TURN_CREDENTIAL=turn_password
```

## Run the app

```bash
# terminal 1: backend
cd minimeet-server
npm run start:dev

# terminal 2: frontend
cd minimeet-client
npm start
```

Open <http://localhost:3000>. The backend listens on <http://localhost:3001> by
default. On a fresh database, create at least one user with `POST /users` before joining because `POST /auth/token/:userId` validates the user exists.

The helper script `_scripts/start_minimeet_dev.sh` starts Docker services and
then runs the backend. Start the frontend separately with `npm start` from
`minimeet-client/`.

## Protobuf code generation

Realtime Socket.IO payloads are defined in `proto/` and generated into both
packages.

```bash
# from repo root
npm run proto:lint
npm run proto:gen
```

Do not edit generated files under `minimeet-client/src/generated/` or
`minimeet-server/src/generated/` by hand.

## Test and build

```bash
# root protobuf lint
npm run proto:lint

# backend
cd minimeet-server
npm run test
npm run build
npm run test:e2e

# frontend
cd minimeet-client
CI=true npm test -- --watchAll=false
npm run build
```

## Common local reset

```bash
# stop containers but keep volumes
docker-compose down

# destructive: remove database/search volumes
docker-compose down -v
```

`_scripts/cleanup_minimeet_dev.sh` also removes volumes and prunes unused Docker
resources, so treat it as destructive for local data.
