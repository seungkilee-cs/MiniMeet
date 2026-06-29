# MiniMeet Protocol Buffers

Single source of truth for every message that crosses the wire between the
React client and the NestJS server (Socket.IO signaling + chat + room events).

## Layout

| File | Covers |
|---|---|
| `signaling.proto` | WebRTC offer/answer/ICE/hang-up + call request/response (and server-enriched `*Received` variants) |
| `chat.proto` | Chat messages, history, typing indicators |
| `room.proto` | Join/leave, participant updates, mesh participant discovery |

Field names use `snake_case` in proto and are emitted as `camelCase` in
TypeScript (ts-proto default), matching the existing client/server field names.

## Code generation

Generation is driven by [Buf](https://buf.build) (no system `protoc` required —
the binary ships via the `@bufbuild/buf` dev dependency) and the `ts-proto`
plugin. Config lives in `buf.yaml` (workspace) and `buf.gen.yaml` (plugins).

```bash
npm install        # from repo root — installs buf + ts-proto
npm run proto:gen  # regenerates both client and server generated/ dirs
npm run proto:lint # lint the schemas
```

Output is written to `minimeet-server/src/generated/` and
`minimeet-client/src/generated/`. Generated files are committed (so neither
package needs a codegen step to build) and carry `/* eslint-disable */`.
**Do not edit generated files by hand** — change the `.proto` and regenerate.

The wire runtime is `@bufbuild/protobuf` (a runtime dependency of both
packages); ts-proto v2 generates `encode`/`decode`/`toJSON` against it.

## Evolving the schema

proto3 rules apply: never reuse or renumber an existing field tag; add new
fields with new tags; mark removed tags `reserved`. Packages are versioned
(`minimeet.<area>.v1`) to allow a future `v2` without breaking `v1` clients.
