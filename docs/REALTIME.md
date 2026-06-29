# Realtime protocol

MiniMeet uses Socket.IO for authenticated realtime events. Chat, room, and
WebRTC signaling payloads are binary Protocol Buffer frames generated from
`proto/` with ts-proto.

## Connection

The client connects with a JWT in the Socket.IO auth payload:

```ts
io(process.env.REACT_APP_SOCKET_URL || "http://localhost:3001", {
  auth: { token },
  transports: ["websocket"],
});
```

`WsAuthGuard` validates the token and attaches `client.data.user` for guarded
messages.

## Encoding rules

- Client wrapper: `minimeet-client/src/services/protoCodec.ts`.
- Server wrapper: `minimeet-server/src/common/proto/proto-codec.ts`.
- Generated files live in both packages under `src/generated/`.
- Event names are Socket.IO strings; payloads are protobuf `Uint8Array` frames.
- Do not send JSON for events already covered by `proto/*.proto` unless the
  event contract is intentionally changed on both sides.

## Room and chat events

| Client emits | Payload | Server emits | Payload | Notes |
| --- | --- | --- | --- | --- |
| `joinRoom` | `JoinRoom { room_id }` | `joinRoomSuccess` / `joinRoomError` | `JoinRoomSuccess` / `JoinRoomError` | Creates the room if missing, adds DB participant, joins Socket.IO room, updates Redis presence. |
| `leaveRoom` | `LeaveRoom { room_id }` | `leaveRoomSuccess` / `leaveRoomError` | `LeaveRoomSuccess` / `LeaveRoomError` | Removes DB/Redis membership and leaves Socket.IO room. |
| — | — | `participantsUpdate` | `ParticipantsUpdate` | Broadcast after joins, leaves, and disconnect cleanup. |
| `sendMessage` | `ChatMessage { room_id, content }` | `newMessage` / `messageError` | `NewMessage` / `MessageError` | Message content is validated and persisted by `MessagesService`. |
| `loadMessageHistory` | `LoadMessageHistory { room_id, limit }` | `messageHistory` / `messageError` | `MessageHistory` / `MessageError` | Recent room history. |
| `get-room-participants` | `GetRoomParticipants { room_id }` | `room-participants` / `room-participants-error` | `RoomParticipants` / `RoomParticipantsError` | Used before creating mesh peer connections. |

## WebRTC signaling events

| Client emits | Payload | Server forwarding event | Payload | Notes |
| --- | --- | --- | --- | --- |
| `webrtc-offer` | `WebRTCOffer` | `webrtc-offer-received` | `OfferReceived` | Server validates sender and recipient are in the same room. |
| `webrtc-answer` | `WebRTCAnswer` | `webrtc-answer-received` | `AnswerReceived` | Sent to the original offerer. |
| `webrtc-ice-candidate` | `IceCandidate` | `webrtc-ice-candidate-received` | `IceCandidateReceived` | Sent to the target peer. |
| `webrtc-hang-up` | `HangUp` | `webrtc-call-ended` | `CallEnded` | Tells the peer to close the connection. |
| `webrtc-call-user` | `CallRequest` | `webrtc-incoming-call` | `IncomingCall` | Legacy/direct call request path kept by the gateway. |
| `webrtc-answer-call` | `CallResponse` | `webrtc-call-answered` | `CallAnswered` | Legacy/direct call response path kept by the gateway. |

The mesh flow primarily uses `get-room-participants`, `webrtc-offer`,
`webrtc-answer`, `webrtc-ice-candidate`, and `webrtc-hang-up`.

## Mesh call flow

```text
startMeshCall()
  -> get-room-participants
  -> ensure local media
  -> create RTCPeerConnection per other participant
  -> add local audio/video tracks
  -> create offer and emit webrtc-offer

receiver gets webrtc-offer-received
  -> ensure local media
  -> create peer for sender
  -> set remote description
  -> create answer and emit webrtc-answer

offerer gets webrtc-answer-received
  -> set remote description

both sides
  -> exchange webrtc-ice-candidate frames
  -> attach remote tracks to video tiles
```

## ICE servers and TURN

`useWebRTCMesh.ts` always includes Google STUN servers:

```text
stun:stun.l.google.com:19302
stun:stun1.l.google.com:19302
```

Optional TURN configuration is read from frontend environment variables:

```bash
REACT_APP_TURN_URL=turn:turn.example.com:3478
REACT_APP_TURN_USERNAME=turn_user
REACT_APP_TURN_CREDENTIAL=turn_password
```

TURN is required for reliable calls between peers behind symmetric NAT or
restrictive firewalls. Without TURN, signaling can succeed while media never
connects.

## Failure handling

- Per-peer `connectionState` is surfaced in the UI.
- When a peer connection enters `failed`, the original offerer attempts an ICE
  restart with `createOffer({ iceRestart: true })`.
- Cleanup stops local media tracks, closes all peer connections, clears remote
  streams, and emits hang-up frames where appropriate.
- Mesh calls are best for up to five participants; larger groups need an SFU.
