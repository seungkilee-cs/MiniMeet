# Suggested Improvements — MiniMeet

A prioritized catalog of changes, enhancements, and fixes identified from a full repository audit.  
Items are grouped by area and tagged with **effort** (S/M/L) and **impact** (Low/Med/High).

---

## 🔴 Critical / Security

### 1. Add Password-Based Authentication
**Effort: M** · **Impact: High**

The current auth flow (`POST /auth/token/:userId`) issues JWTs without any credential verification — anyone who knows a user ID can impersonate them.

**Suggested changes:**
- Add a `password` (hashed with bcrypt) column to the `User` entity.
- Create a `POST /auth/login` endpoint that verifies email + password before issuing a JWT.
- Add registration endpoint with password hashing.
- Keep the existing "dev-mode" token endpoint behind a `NODE_ENV=development` guard.

**Files:**
- `minimeet-server/src/users/entities/user.entity.ts`
- `minimeet-server/src/auth/auth.controller.ts`
- `minimeet-server/src/auth/auth.service.ts`

---

### 2. Add Rate Limiting
**Effort: S** · **Impact: High**

No rate limiting exists on API or WebSocket endpoints — vulnerable to brute-force and denial-of-service.

**Suggested changes:**
- Install `@nestjs/throttler` and apply `ThrottlerGuard` globally.
- Apply stricter limits to `POST /auth/token` and WebSocket events like `sendMessage`.

**Files:**
- `minimeet-server/src/app.module.ts`
- `minimeet-server/src/main.ts`

---

### 3. Input Sanitization for Chat Messages
**Effort: S** · **Impact: High**

Chat message content is validated for length but not sanitized for XSS. Messages are rendered as-is on the client.

**Suggested changes:**
- Sanitize HTML in message DTOs (`CreateMessageDto`) using a library like `sanitize-html`.
- On the frontend, ensure messages are rendered as text content (not `dangerouslySetInnerHTML`).

**Files:**
- `minimeet-server/src/messages/dto/create-message.dto.ts`
- `minimeet-client/src/components/ChatRoom.tsx`

---

## 🟠 Architecture & Code Quality

### 4. Decompose the Monolithic VideoGateway
**Effort: L** · **Impact: High**

`video.gateway.ts` is **786 lines** and handles three unrelated concerns: chat messaging, room management, and WebRTC signaling. This makes it hard to test and extend.

**Suggested refactoring:**
- Extract `ChatGateway` — handles `sendMessage`, `loadMessageHistory` events.
- Extract `RoomGateway` — handles `joinRoom`, `leaveRoom`, `participantsUpdate` events.
- Keep `VideoGateway` focused on WebRTC signaling (`webrtc-offer`, `webrtc-answer`, `ice-candidate`, `call-ended`).
- Create a shared `GatewayHelpers` service for `ensureSocketMapping`, `validateRoomMembership`, `emitToUser`, `enrichParticipants`.

**Files:**
- `minimeet-server/src/video/video.gateway.ts` → split into 3 files
- `minimeet-server/src/video/video.module.ts`

---

### 5. Replace `any` Types with Proper Interfaces
**Effort: M** · **Impact: Med**

Numerous uses of `any` across both client and server reduce TypeScript's value:
- `SearchService`: All parameters/returns typed as `any` (messages, users, rooms).
- `AnalyticsService`: `calculateAverageStats(statsArray: any[])`, `groupByDay(events: any[])`, etc.
- `ApiClient` (frontend): `searchUsers`, `searchRooms`, `getUsers`, `createUser` all return `Promise<any>`.

**Suggested changes:**
- Define proper interfaces for `SearchResult`, `AnalyticsEvent`, `CallMetrics` response shapes.
- Use generics on the `ApiClient` methods instead of `any`.

---

### 6. Remove Backup and Temp Files
**Effort: S** · **Impact: Low**

The following dead files exist in `minimeet-client/src/`:
- `App.css.backup`
- `App.css.old`
- `App.tsx.backup`
- `App.tsx.temp`

**Action:** Delete these files and add `*.backup`, `*.old`, `*.temp` to `.gitignore`.

---

### 7. Clean Up Duplicate `.gitignore` Entries
**Effort: S** · **Impact: Low**

The root `.gitignore` has duplicated blocks (lines 1–46 repeat with slight formatting differences). The file also references frameworks not used in this project (Nuxt, Next.js, Vue, Parcel, FuseBox).

**Action:** Deduplicate and trim to only relevant entries.

---

## 🟡 Testing

### 8. Add Meaningful Unit Tests
**Effort: L** · **Impact: High**

All existing `.spec.ts` files contain only boilerplate "should be defined" checks:
- `auth.controller.spec.ts`, `auth.service.spec.ts`
- `rooms.controller.spec.ts`, `rooms.service.spec.ts`
- `messages.controller.spec.ts`, `messages.service.spec.ts`
- `users.controller.spec.ts`, `users.service.spec.ts`
- `video.gateway.spec.ts`

**Priority test cases:**
- `AuthService.generateToken` / `validateToken` — verify Redis session creation, token validation, expiry handling.
- `RoomsService.addUserToRoom` — verify capacity checks, duplicate user prevention.
- `MessagesService.create` — verify message persistence and Elasticsearch indexing.
- `VideoGateway.handleJoinRoom` / `handleLeaveRoom` — verify room state management and participant broadcasting.

**Frontend:**
- `App.test.tsx` only checks render — add tests for auth flow, socket connection, and room joining.

---

### 9. Add End-to-End Tests
**Effort: L** · **Impact: Med**

`minimeet-server/test/` has only a basic `app.e2e-spec.ts`. Add E2E tests for:
- Full auth flow (register → login → connect WebSocket → join room → send message).
- WebRTC signaling sequence (offer → answer → ICE candidates).
- Admin CRUD operations.

---

## 🟢 Enhancements

### 10. Add Health Check Endpoints
**Effort: S** · **Impact: Med**

The README references `/health`, `/health/db`, and `/health/socket` endpoints, but these don't appear to be implemented.

**Suggested changes:**
- Install `@nestjs/terminus`.
- Add `HealthModule` with checks for MySQL, MongoDB, Redis, and Elasticsearch connectivity.

---

### 11. Integrate gRPC with Existing Protobufs
**Effort: M** · **Impact: Med**

Protobuf definitions exist (`src/protos/auth.proto`, `rooms.proto`) and `@grpc/grpc-js` is already a dependency, but gRPC is not wired into any module.

**Options:**
- Implement gRPC microservice transport for inter-service communication.
- Or remove the proto files and gRPC dependencies to reduce dead code.

---

### 12. Add Client-Side State Management
**Effort: M** · **Impact: Med**

All state lives in `App.tsx` as `useState` hooks (auth token, connection status, room state, messages, participants). The component is ~293 lines and growing.

**Suggested changes:**
- Extract state into React Context providers (e.g., `AuthContext`, `RoomContext`, `ChatContext`).
- Or adopt a lightweight state manager like Zustand.

---

### 13. Add Pagination for Messages and Search Results
**Effort: M** · **Impact: Med**

`MessagesService.findRecentByRoom` has a hard `limit` but no cursor/offset pagination. `SearchService.searchMessages` similarly caps at 50 results with no pagination.

**Suggested changes:**
- Implement cursor-based pagination using `createdAt` timestamps.
- Add `before`/`after` parameters to the socket events and REST endpoints.

---

### 14. Add WebRTC TURN Server Configuration
**Effort: S** · **Impact: Med**

The WebRTC hooks (`useWebRTC.ts`, `useWebRTCMesh.ts`) only configure STUN servers. Connections will fail behind symmetric NATs without a TURN server.

**Suggested changes:**
- Make ICE server configuration environment-driven.
- Add TURN server support with credential rotation.
- Document TURN server setup in the README.

---

### 15. Implement Graceful Shutdown
**Effort: S** · **Impact: Med**

No shutdown hooks exist for cleanly disconnecting Socket.IO clients, draining Redis connections, or closing DB pools.

**Suggested changes:**
- Use NestJS lifecycle hooks (`OnModuleDestroy`, `BeforeApplicationShutdown`).
- Call `app.enableShutdownHooks()` in `main.ts`.
- Disconnect Redis, close Elasticsearch, and notify connected sockets before shutdown.

---

### 16. Add Docker Support for Full-Stack Dev
**Effort: M** · **Impact: Med**

The current `docker-compose.yml` only runs infrastructure (MySQL, MongoDB, Redis, Elasticsearch). Backend and frontend must be started manually.

**Suggested changes:**
- Add `Dockerfile` for `minimeet-server` and `minimeet-client`.
- Add `app` and `client` services to `docker-compose.yml` for one-command startup.
- Optionally create `docker-compose.dev.yml` with volume mounts for hot-reload.

---

### 17. Consistent Logging (Replace `console.*` with NestJS Logger)
**Effort: S** · **Impact: Low**

A few places use `console.error` / `console.log` directly instead of the NestJS `Logger`:
- `minimeet-server/src/messages/messages.service.ts` (line 50): `console.error('Failed to index message:', error)`
- `minimeet-server/src/main.ts` (lines 35-36): `console.log(...)` for startup messages

**Action:** Replace with `Logger` instances for consistent, filterable log output.

---

### 18. Add OpenAPI/Swagger Documentation
**Effort: S** · **Impact: Med**

No API documentation generator is configured.

**Suggested changes:**
- Install `@nestjs/swagger`.
- Add `@ApiTags`, `@ApiOperation`, `@ApiResponse` decorators to controllers.
- Mount Swagger UI at `/api/docs`.

---

### 19. Frontend Error Boundaries and Retry Logic
**Effort: S** · **Impact: Med**

The frontend has a toast notification system but no React error boundaries. WebSocket disconnections don't trigger automatic reconnection.

**Suggested changes:**
- Add `ErrorBoundary` components around `ChatRoom` and `VideoChatMesh`.
- Implement Socket.IO reconnection logic with exponential backoff.
- Show reconnection UI state to users.

---

### 20. MUI Integration Cleanup
**Effort: S** · **Impact: Low**

`@mui/material`, `@emotion/react`, and `@emotion/styled` are listed as dependencies but appear to have limited usage. The app primarily uses custom CSS.

**Action:** Either adopt MUI components more broadly or remove the unused dependencies to reduce bundle size (~200KB+ gzipped).

---

## Summary Priority Matrix

| Priority | Items | Theme |
|---|---|---|
| **P0 — Do Now** | #1, #2, #3 | Security fundamentals |
| **P1 — Next Sprint** | #4, #5, #8, #17 | Code quality & testability |
| **P2 — Soon** | #6, #7, #10, #15, #18 | Hygiene & operational readiness |
| **P3 — Backlog** | #9, #11, #12, #13, #14, #16, #19, #20 | Feature depth & DX |
