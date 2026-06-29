# MiniMeet client

React + TypeScript frontend for MiniMeet.

## Responsibilities

- Lobby and green-room flow before joining a room. The current token request sends the entered name to `POST /auth/token/:userId`; seed/create the matching user first in a fresh backend.
- Socket.IO connection with JWT auth.
- Protobuf-encoded room, chat, and WebRTC event payloads.
- Mesh WebRTC call UI with local/remote tiles, mic/camera toggles, active
  speaker highlight, tile pinning, and connection-state labels.
- Side drawer for members and chat.
- Development admin panel for users/rooms.

## Key files

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Top-level lobby/prejoin/room shell state and Socket.IO listener registration. |
| `src/components/Lobby.tsx` | Display name and room entry. |
| `src/components/PreJoin.tsx` | Camera/mic preview and initial media toggles. |
| `src/components/VideoChatMesh.tsx` | Mesh call controls and video tile rendering. |
| `src/hooks/useWebRTCMesh.ts` | WebRTC peer connection, media, ICE, and signaling orchestration. |
| `src/components/ChatRoom.tsx` | Room chat, message history, and message search UI. |
| `src/services/api.ts` | REST API wrapper and bearer-token injection. |
| `src/services/socket.ts` | Socket.IO wrapper and protobuf event helpers. |
| `src/services/protoCodec.ts` | Binary payload normalization for generated protobuf codecs. |
| `src/generated/` | Generated ts-proto files. Do not edit by hand. |

## Environment

Optional `.env.local`:

```bash
REACT_APP_API_URL=http://localhost:3001
REACT_APP_SOCKET_URL=http://localhost:3001

# Optional TURN relay for restrictive NAT/firewall environments
REACT_APP_TURN_URL=turn:turn.example.com:3478
REACT_APP_TURN_USERNAME=turn_user
REACT_APP_TURN_CREDENTIAL=turn_password
```

## Commands

```bash
npm install
npm start
CI=true npm test -- --watchAll=false
npm run build
```

`npm start` serves the app at <http://localhost:3000>.

## Realtime contract

The client expects Socket.IO events described in
[`../docs/REALTIME.md`](../docs/REALTIME.md). When changing a realtime payload:

1. Edit the relevant `.proto` file in `../proto/`.
2. Run `npm run proto:gen` from the repository root.
3. Update both client and server event handling together.
