# Architecture

## Runtime topology

```text
Browser / React client
  ├─ REST over HTTP for auth, CRUD, search, analytics
  └─ Socket.IO WebSocket for rooms, chat, participants, WebRTC signaling
        │
NestJS server
  ├─ Controllers: auth, users, rooms, messages, search, analytics
  ├─ VideoGateway: authenticated Socket.IO + protobuf frames
  ├─ TypeORM entities: User, Room, Message
  ├─ Redis: token sessions, room membership, userId <-> socketId map
  ├─ MongoDB: analytics events and call metrics
  └─ Elasticsearch: search queries
```

WebRTC media is peer-to-peer after signaling completes. The server forwards only
signaling messages and does not relay audio/video.

## Client responsibilities

Primary files:

- `minimeet-client/src/App.tsx` owns lobby/green-room/call-room state,
  connects the Socket.IO client, registers room/chat event listeners, and
  renders the shell.
- `components/Lobby.tsx` collects display name and room.
- `components/PreJoin.tsx` previews local camera/microphone and captures the
  initial mic/camera state before joining.
- `components/VideoChatMesh.tsx` renders local/remote tiles, active speaker
  highlighting, pinning, and call controls.
- `hooks/useWebRTCMesh.ts` owns local media acquisition, peer connections,
  ICE/TURN/STUN configuration, offer/answer/candidate exchange, and cleanup.
- `services/api.ts` wraps REST calls and stores JWTs in `localStorage`.
- `services/socket.ts` wraps Socket.IO emits/listeners and encodes/decodes
  protobuf frames.
- `services/protoCodec.ts` normalizes browser binary payloads into
  `Uint8Array` for generated ts-proto decoders.

## Server responsibilities

Primary modules:

| Module | Responsibility |
| --- | --- |
| `AuthModule` | Generate JWTs for known users, create Redis token sessions, logout one/all sessions, expose active session summaries. |
| `UsersModule` | User CRUD using TypeORM. |
| `RoomsModule` | Room CRUD, participant joins/leaves, participant lookup. |
| `MessagesModule` | Message persistence and recent room history. |
| `VideoModule` | Authenticated Socket.IO gateway for room, chat, participant, and WebRTC events. |
| `AnalyticsModule` | MongoDB-backed user/room activity and call quality metrics. |
| `SearchModule` | Elasticsearch-backed message, user, and room search. |
| `Common` | Redis provider, session service, socket mapping service, protobuf codec. |

## Persistence model

### MySQL / TypeORM

```text
User
  id uuid primary key
  email unique
  username
  isActive
  createdAt / updatedAt
  many-to-many rooms

Room
  id uuid primary key
  name unique
  maxParticipants default 4
  isActive
  createdAt / updatedAt
  many-to-many participants

Message
  id uuid primary key
  content text
  sender eager many-to-one User
  room eager many-to-one Room
  createdAt
  isActive
```

In development, TypeORM `synchronize` is enabled. In production, it is disabled
by `NODE_ENV=production`; use migrations/schema management before deploying.

### Redis

- `token:<jwt>` stores session data with TTL.
- `user:tokens:<userId>` tracks tokens for logout-all.
- `room:<roomId>:users` tracks active room participants for realtime broadcast.
- `user:sockets` maps authenticated user IDs to Socket.IO socket IDs for
  targeted WebRTC signaling.

### MongoDB

- `analytics_events` stores user/room event documents.
- `call_metrics` stores call statistics and network/quality snapshots.

### Elasticsearch

The search service queries Elasticsearch for messages, users, and rooms. Keep
indexing behavior in sync with any entity or analytics schema changes.

## Main user flow

```text
Lobby submit
  -> PreJoin preview (getUserMedia only for preview)
  -> POST /auth/token/:userId (requires an existing user row)
  -> Socket.IO connect with auth.token
  -> joinRoom protobuf frame
  -> server validates socket auth, creates room if needed, updates MySQL/Redis
  -> joinRoomSuccess + participantsUpdate protobuf frames
  -> Start Call
  -> get-room-participants
  -> RTCPeerConnection per peer
  -> webrtc-offer / webrtc-answer / webrtc-ice-candidate protobuf frames
  -> direct peer media streams
```

## WebRTC scaling model

MiniMeet uses a full mesh. Each participant sends media to every other
participant, so upload bandwidth and peer connection count grow linearly per
client and quadratically across the room. The UI caps guidance at five
participants (`MESH_MAX_PARTICIPANTS = 5`). Larger meetings should move to an
SFU architecture.
