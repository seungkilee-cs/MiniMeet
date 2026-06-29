# Slack-Like Redesign Plan for MiniMeet

A comprehensive research and engineering plan for evolving MiniMeet from a single-room video chat demo into a multi-workspace, multi-channel communication platform modeled after Slack and Discord.

---

## Table of Contents

1. [Current State vs. Target State](#1-current-state-vs-target-state)
2. [Data Model Redesign](#2-data-model-redesign)
3. [New Feature Areas](#3-new-feature-areas)
4. [Backend Architectural Changes](#4-backend-architectural-changes)
5. [Frontend Architectural Changes](#5-frontend-architectural-changes)
6. [Real-Time Event System Redesign](#6-real-time-event-system-redesign)
7. [Scaling Considerations](#7-scaling-considerations)
8. [Migration Strategy](#8-migration-strategy)

---

## 1. Current State vs. Target State

### What MiniMeet Has Today

| Concept | Current Implementation |
|---|---|
| **Users** | UUID, email, username — no passwords, no profiles |
| **Rooms** | Flat list, max 4 participants, single-purpose (chat + video) |
| **Messages** | Tied to a Room, flat list, no threads, no edits, no reactions |
| **Auth** | JWT issued by user ID alone — no credential verification |
| **Video** | WebRTC mesh — works for 2–4 peers |
| **Search** | Elasticsearch across messages, users, rooms |
| **Real-Time** | Single Socket.IO gateway handles everything |
| **Frontend** | Single `App.tsx` component manages all state |

### What a Slack/Discord-Like Product Needs

| Concept | Target |
|---|---|
| **Workspaces** | Isolated tenants (like a Slack workspace or Discord server) |
| **Channels** | Many channels per workspace (text, voice, announcement) |
| **Threads** | Reply threads under any message |
| **Direct Messages** | 1-on-1 and group DMs outside of channels |
| **Rich Messages** | Edits, deletes, reactions, embeds, file attachments, mentions |
| **Roles & Permissions** | Owner → Admin → Member → Guest per workspace |
| **Presence** | Online / idle / do-not-disturb / offline indicators |
| **Notifications** | Per-channel mute, @mentions, unread counts, push |
| **File Uploads** | Images, documents, media with previews |
| **Voice/Video Channels** | Persistent voice rooms (like Discord voice channels) |
| **User Profiles** | Avatars, status messages, display names per workspace |
| **Onboarding** | Registration, email verification, workspace invites |

---

## 2. Data Model Redesign

The current 3-entity model (`User`, `Room`, `Message`) must expand significantly. Below is the proposed entity-relationship design.

### Entity-Relationship Diagram

```
┌──────────────┐       ┌──────────────────┐       ┌──────────────┐
│   Workspace  │──────<│ WorkspaceMember   │>──────│     User     │
│              │       │                  │       │              │
│ id (PK)      │       │ workspaceId (FK) │       │ id (PK)      │
│ name         │       │ userId (FK)      │       │ email        │
│ slug         │       │ role (enum)      │       │ passwordHash │
│ iconUrl      │       │ displayName      │       │ username     │
│ ownerId (FK) │       │ joinedAt         │       │ avatarUrl    │
│ createdAt    │       └──────────────────┘       │ status       │
└──────┬───────┘                                  │ lastSeenAt   │
       │                                          │ createdAt    │
       │  1:N                                     └──────────────┘
       │
┌──────┴───────┐       ┌──────────────────┐
│   Channel    │──────<│  ChannelMember   │
│              │       │                  │
│ id (PK)      │       │ channelId (FK)   │
│ workspaceId  │       │ userId (FK)      │
│ name         │       │ role (enum)      │
│ type (enum)  │       │ lastReadAt       │
│ topic        │       │ isMuted          │
│ isPrivate    │       │ joinedAt         │
│ isArchived   │       └──────────────────┘
│ createdBy    │
│ position     │
│ createdAt    │
└──────┬───────┘
       │  1:N
       │
┌──────┴───────┐       ┌──────────────────┐
│   Message    │──────<│    Reaction      │
│              │       │                  │
│ id (PK)      │       │ messageId (FK)   │
│ channelId    │       │ userId (FK)      │
│ senderId     │       │ emoji            │
│ content      │       │ createdAt        │
│ parentId     │       └──────────────────┘
│ editedAt     │
│ isDeleted    │       ┌──────────────────┐
│ attachments  │──────<│   Attachment     │
│ mentions     │       │                  │
│ type (enum)  │       │ id (PK)          │
│ createdAt    │       │ messageId (FK)   │
└──────────────┘       │ fileName         │
                       │ fileUrl          │
                       │ fileSize         │
                       │ mimeType         │
                       │ thumbnailUrl     │
                       └──────────────────┘
```

### Key Differences from Current Model

| Current Entity | Redesigned Entity | What Changes |
|---|---|---|
| `User` | `User` | Add `passwordHash`, `avatarUrl`, `status`, `lastSeenAt` |
| `Room` | `Workspace` + `Channel` | Rooms become two-level: workspaces contain channels |
| `Message` | `Message` | Add `parentId` (threads), `editedAt`, `isDeleted`, `mentions`, `attachments` |
| *(none)* | `WorkspaceMember` | Joins users to workspaces with roles |
| *(none)* | `ChannelMember` | Per-channel membership, mute settings, unread tracking |
| *(none)* | `Reaction` | Emoji reactions on messages |
| *(none)* | `Attachment` | File metadata for uploads |

### Channel Types (enum)

```typescript
enum ChannelType {
  TEXT = 'text',          // Standard text channel
  VOICE = 'voice',       // Persistent voice/video channel (like Discord)
  ANNOUNCEMENT = 'announcement', // Only admins can post
  DM = 'dm',             // 1-on-1 direct message (virtual channel)
  GROUP_DM = 'group_dm', // Multi-party DM
}
```

### Workspace Roles (enum)

```typescript
enum WorkspaceRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
  GUEST = 'guest',       // Limited to specific channels
}
```

---

## 3. New Feature Areas

### 3.1 Workspace Management
- Create, rename, delete workspaces
- Invite users via email or shareable invite link (with expiration)
- Workspace settings (icon, name, default channel)
- Workspace discovery (public vs. private)

### 3.2 Channel System
- Create/archive/delete channels within a workspace
- Private channels (invite-only) vs. public (any workspace member can join)
- Channel topics and pinned messages
- Drag-to-reorder channels in sidebar (position column)

### 3.3 Threaded Conversations
- Any message can become a thread parent via `parentId`
- Thread replies appear in a slide-out panel (like Slack)
- "Also send to channel" option for thread replies
- Thread participant tracking and notification

### 3.4 Rich Messaging
- **Edit messages**: Update `content`, set `editedAt` timestamp, show "(edited)" indicator
- **Delete messages**: Soft-delete via `isDeleted` flag, show "This message was deleted"
- **Emoji reactions**: Toggle reactions on messages, show reaction counts
- **@Mentions**: Parse `@username` or `@channel` in message content, store in `mentions` array, trigger notifications
- **Markdown support**: Bold, italic, code blocks, links in messages
- **Link previews**: Unfurl URLs with Open Graph metadata

### 3.5 Direct Messages
- 1-on-1 DMs modeled as private channels of type `DM`
- Group DMs (2–8 people) as type `GROUP_DM`
- DMs live outside the workspace channel list but in a separate "Direct Messages" sidebar section

### 3.6 File Uploads & Attachments
- Upload images, documents, and media to messages
- Store files in object storage (S3/MinIO) with metadata in `Attachment` entity
- Generate thumbnails for images and video
- Drag-and-drop upload in chat input
- File size limits per workspace tier

### 3.7 Presence System
- Track user status: `online`, `idle`, `dnd`, `offline`
- Set custom status message with optional emoji (e.g., "🏠 Working from home")
- Auto-idle after configurable inactivity period
- Presence propagated via Redis pub/sub + Socket.IO broadcast

### 3.8 Notification System
- **Unread counts**: Track per-channel via `ChannelMember.lastReadAt` vs. latest message timestamp
- **@Mention alerts**: Real-time badge + optional push notification
- **Channel muting**: `ChannelMember.isMuted` suppresses notifications
- **Push notifications**: Web push (Service Workers) for background/mobile

### 3.9 Roles & Permissions
- Workspace-level roles determine global abilities (create channels, invite, kick)
- Channel-level roles override (channel admin, channel member)
- Permission checks enforced at the service layer via NestJS guards

### 3.10 Voice/Video Channels (Discord-style)
- Channels of type `VOICE` are persistent rooms users can join/leave at will
- Show who is currently in a voice channel in the sidebar
- Reuse existing WebRTC mesh for small rooms (≤4)
- Plan for SFU (Selective Forwarding Unit) for rooms >4 participants

---

## 4. Backend Architectural Changes

### 4.1 New NestJS Modules

```
src/
├── auth/                 # REWORKED: bcrypt passwords, refresh tokens, OAuth
├── users/                # REWORKED: profiles, avatars, status
├── workspaces/           # NEW: workspace CRUD, invites, settings
│   ├── workspace.entity.ts
│   ├── workspace-member.entity.ts
│   ├── workspace-invite.entity.ts
│   ├── workspaces.controller.ts
│   ├── workspaces.service.ts
│   └── workspaces.module.ts
├── channels/             # NEW: replaces "rooms" — channel CRUD, membership
│   ├── channel.entity.ts
│   ├── channel-member.entity.ts
│   ├── channels.controller.ts
│   ├── channels.service.ts
│   └── channels.module.ts
├── messages/             # REWORKED: threads, edits, deletes, reactions
│   ├── message.entity.ts
│   ├── reaction.entity.ts
│   ├── attachment.entity.ts
│   ├── messages.controller.ts
│   ├── messages.service.ts
│   └── messages.module.ts
├── presence/             # NEW: online status, custom status
│   ├── presence.gateway.ts
│   ├── presence.service.ts
│   └── presence.module.ts
├── notifications/        # NEW: unread counts, push notifications
│   ├── notifications.service.ts
│   └── notifications.module.ts
├── uploads/              # NEW: file storage, thumbnail generation
│   ├── uploads.controller.ts
│   ├── uploads.service.ts
│   └── uploads.module.ts
├── gateway/              # REWORKED: split the monolith
│   ├── chat.gateway.ts       # Message send/receive, typing indicators
│   ├── channel.gateway.ts    # Join/leave channels, participant updates
│   ├── voice.gateway.ts      # WebRTC signaling only
│   └── gateway.module.ts
├── permissions/          # NEW: guards and decorators for RBAC
│   ├── roles.guard.ts
│   ├── roles.decorator.ts
│   └── permissions.module.ts
├── search/               # ENHANCED: workspace-scoped search
├── analytics/            # ENHANCED: workspace-scoped analytics
└── common/               # ENHANCED: shared services
```

### 4.2 Authentication Overhaul

| Feature | Current | Target |
|---|---|---|
| Login | Token by user ID | Email + password (bcrypt) |
| Registration | Admin-created only | Self-service with email verification |
| Token refresh | None | Refresh token rotation (stored in Redis) |
| OAuth | None | Google, GitHub provider support via Passport |
| Session | Single JWT | Access token (15m) + refresh token (7d) |

### 4.3 Database Changes

- **Drop** the `room` table; replace with `workspace` + `channel`
- **Migrate** existing rooms → channels within a default workspace
- **Add** `workspace_member`, `channel_member`, `reaction`, `attachment`, `workspace_invite` tables
- **Add** columns to `user`: `passwordHash`, `avatarUrl`, `status`, `statusMessage`, `lastSeenAt`
- **Add** columns to `message`: `parentId`, `editedAt`, `isDeleted`, `mentions` (JSON), `type`

### 4.4 File Storage

- Use **MinIO** (S3-compatible) for local development, upgrade to AWS S3 for production
- Add MinIO service to `docker-compose.yml`
- `UploadsService` handles pre-signed URL generation, validation, and thumbnail creation
- Store file metadata in `Attachment` entity, reference from `Message`

---

## 5. Frontend Architectural Changes

### 5.1 State Management

The monolithic `App.tsx` must be decomposed. Proposed architecture:

```
src/
├── stores/                       # Zustand or React Context
│   ├── useAuthStore.ts           # Token, user profile, login/logout
│   ├── useWorkspaceStore.ts      # Active workspace, workspace list
│   ├── useChannelStore.ts        # Channels in active workspace, active channel
│   ├── useMessageStore.ts        # Messages by channel, thread state
│   ├── usePresenceStore.ts       # User online statuses
│   └── useNotificationStore.ts   # Unread counts, mention badges
├── layouts/
│   ├── AppShell.tsx              # Workspace sidebar + channel + content
│   ├── WorkspaceSidebar.tsx      # Left-edge workspace icons (like Discord)
│   ├── ChannelSidebar.tsx        # Channel list + DMs
│   └── ContentArea.tsx           # Messages + thread panel + video
├── pages/
│   ├── LoginPage.tsx
│   ├── RegisterPage.tsx
│   ├── WorkspaceHome.tsx
│   └── ChannelView.tsx
├── components/
│   ├── message/
│   │   ├── MessageList.tsx
│   │   ├── MessageBubble.tsx
│   │   ├── MessageInput.tsx      # Rich input with markdown, file upload
│   │   ├── ThreadPanel.tsx
│   │   └── ReactionPicker.tsx
│   ├── channel/
│   │   ├── ChannelHeader.tsx
│   │   ├── ChannelListItem.tsx
│   │   └── CreateChannelModal.tsx
│   ├── workspace/
│   │   ├── WorkspaceIcon.tsx
│   │   ├── WorkspaceSettings.tsx
│   │   └── InviteModal.tsx
│   ├── presence/
│   │   ├── PresenceIndicator.tsx
│   │   └── UserStatusEditor.tsx
│   ├── video/
│   │   ├── VoiceChannel.tsx
│   │   └── VideoGrid.tsx
│   └── shared/
│       ├── Avatar.tsx
│       ├── Badge.tsx
│       ├── Modal.tsx
│       └── Tooltip.tsx
└── services/
    ├── api.ts                    # Enhanced Axios client
    ├── socket.ts                 # Enhanced Socket.IO client
    └── fileUpload.ts             # Upload service
```

### 5.2 Layout: Three-Column Design

```
┌──────┬─────────────┬──────────────────────────────┐
│  WS  │  Channels   │        Content Area          │
│ icons│  sidebar    │                              │
│      │             │  ┌────────────────────────┐  │
│  [W] │  # general  │  │  Channel Header        │  │
│  [W] │  # random   │  ├────────────────────────┤  │
│  [W] │  # dev      │  │                        │  │
│      │             │  │  Message List           │  │
│  [+] │  ─── DMs ── │  │                        │  │
│      │  @alice     │  │                        │  │
│      │  @bob       │  ├────────────────────────┤  │
│      │             │  │  Message Input          │  │
│      │             │  └────────────────────────┘  │
└──────┴─────────────┴──────────────────────────────┘
 ~60px    ~240px              flex: 1
```

- **Workspace sidebar** (far left): Vertical strip of workspace icons, like Discord's server list
- **Channel sidebar**: Channel list, DMs, search bar for the active workspace
- **Content area**: Channel header, scrollable message list, rich input bar, and optional thread side-panel

### 5.3 Routing

Add React Router for proper navigation:

```
/login
/register
/workspace/:workspaceId
/workspace/:workspaceId/channel/:channelId
/workspace/:workspaceId/channel/:channelId/thread/:messageId
/workspace/:workspaceId/dm/:dmChannelId
```

---

## 6. Real-Time Event System Redesign

### 6.1 Namespace / Room Strategy

Instead of one flat Socket.IO namespace, scope events by workspace and channel:

```
Socket.IO rooms (server-side):
  workspace:{workspaceId}              → workspace-wide events (member join/leave, presence)
  channel:{channelId}                  → channel-specific events (messages, typing)
  user:{userId}                        → personal events (DMs, notifications, mentions)
```

### 6.2 Event Catalog

| Event | Direction | Room Scope | Payload |
|---|---|---|---|
| `message:new` | Server → Client | `channel:{id}` | `{ message, channelId }` |
| `message:edit` | Server → Client | `channel:{id}` | `{ messageId, content, editedAt }` |
| `message:delete` | Server → Client | `channel:{id}` | `{ messageId }` |
| `message:reaction` | Server → Client | `channel:{id}` | `{ messageId, emoji, userId, action }` |
| `typing:start` | Client → Server | `channel:{id}` | `{ channelId }` |
| `typing:stop` | Client → Server | `channel:{id}` | `{ channelId }` |
| `typing:update` | Server → Client | `channel:{id}` | `{ channelId, users[] }` |
| `presence:update` | Server → Client | `workspace:{id}` | `{ userId, status }` |
| `channel:created` | Server → Client | `workspace:{id}` | `{ channel }` |
| `channel:archived` | Server → Client | `workspace:{id}` | `{ channelId }` |
| `member:joined` | Server → Client | `workspace:{id}` | `{ user, workspaceId }` |
| `notification:new` | Server → Client | `user:{id}` | `{ type, channelId, ... }` |
| `unread:update` | Server → Client | `user:{id}` | `{ channelId, count, lastMessageAt }` |
| `voice:join` | Bidirectional | `channel:{id}` | `{ userId, channelId }` |
| `voice:leave` | Bidirectional | `channel:{id}` | `{ userId, channelId }` |
| `webrtc:offer` | Bidirectional | P2P | `{ sdp, toUserId }` |
| `webrtc:answer` | Bidirectional | P2P | `{ sdp, toUserId }` |
| `webrtc:ice` | Bidirectional | P2P | `{ candidate, toUserId }` |

### 6.3 Typing Indicators

- Client emits `typing:start` when user begins typing, `typing:stop` after 3s of no keystrokes
- Server aggregates and broadcasts `typing:update` to the channel with the list of currently-typing users
- Display "Alice is typing…" or "Alice and Bob are typing…" below the message input

---

## 7. Scaling Considerations

### 7.1 Horizontal Scaling with Redis Adapter

The current single-process Socket.IO server cannot scale horizontally. To support multiple Node.js instances behind a load balancer:

- Use `@socket.io/redis-adapter` to share Socket.IO rooms across processes
- Configure sticky sessions at the load balancer (nginx, ALB) or use the Redis adapter's built-in room syncing
- Add to `docker-compose.yml`: a Redis instance dedicated to pub/sub (or reuse the existing one with a separate DB index)

### 7.2 Database Scaling

- **Read replicas**: Add MySQL read replicas for heavy read queries (message history, search)
- **Connection pooling**: Configure TypeORM pool size to match expected concurrency
- **Message table partitioning**: Partition the `message` table by `channelId` or by month for large workspaces
- **Caching**: Cache frequently accessed data (channel lists, workspace memberships) in Redis with TTLs

### 7.3 SFU for Video at Scale

The current WebRTC mesh topology breaks down beyond 4 participants. For larger voice channels:

- Integrate a **Selective Forwarding Unit** (SFU) like **mediasoup** or **Janus**
- The SFU receives each participant's media stream once and selectively forwards it to other participants
- Reduces client upload bandwidth from O(N) to O(1)
- Consider running the SFU as a separate microservice, connected to the main backend via gRPC (leveraging the existing `.proto` files)

### 7.4 Message Delivery Guarantees

- Queue message writes through Redis Streams or Bull queues to handle spikes
- Implement client-side optimistic updates (show the message immediately, reconcile with server confirmation)
- Add message IDs generated client-side (UUIDv7) to enable idempotent retries

---

## 8. Migration Strategy

A phased approach to evolve the existing codebase without a full rewrite:

### Phase 1: Foundation (Weeks 1–2)
- [ ] Add password auth (bcrypt) with registration and login flows
- [ ] Create `Workspace` and `WorkspaceMember` entities
- [ ] Rename `Room` → `Channel`, add `workspaceId` foreign key
- [ ] Add `ChannelMember` entity with `lastReadAt`
- [ ] Migrate the monolithic `VideoGateway` into `ChatGateway`, `ChannelGateway`, `VoiceGateway`
- [ ] Add React Router to the frontend

### Phase 2: Multi-Channel Experience (Weeks 3–4)
- [ ] Build workspace and channel CRUD APIs
- [ ] Build the three-column frontend layout (workspace icons, channel sidebar, content area)
- [ ] Implement state management (Zustand stores)
- [ ] Enable joining/switching multiple channels without disconnecting
- [ ] Implement unread count tracking via `lastReadAt`

### Phase 3: Rich Messaging (Weeks 5–6)
- [ ] Add message editing and soft-deletion
- [ ] Implement threaded conversations (`parentId`)
- [ ] Add emoji reactions
- [ ] Add @mention parsing and notification
- [ ] Add typing indicators
- [ ] Add markdown rendering in messages

### Phase 4: Collaboration Features (Weeks 7–8)
- [ ] Implement file upload (MinIO/S3) and attachment display
- [ ] Implement DMs (1-on-1 and group)
- [ ] Add user presence system (online/idle/dnd/offline)
- [ ] Add workspace invite system (email + invite links)
- [ ] Implement roles & permissions (RBAC guards)

### Phase 5: Scale & Polish (Weeks 9–10)
- [ ] Add Redis adapter for horizontal Socket.IO scaling
- [ ] Evaluate and prototype SFU integration for large voice channels
- [ ] Add push notifications (Web Push API)
- [ ] Performance audit: lazy loading, virtualized message lists, bundle splitting
- [ ] Accessibility audit: keyboard navigation, screen reader support, contrast ratios

---

## Appendix: Technology Additions

| Tool | Purpose | Replaces |
|---|---|---|
| **bcrypt** | Password hashing | *(none — currently no passwords)* |
| **Passport (Google, GitHub)** | OAuth social login | *(none)* |
| **React Router** | Client-side routing | *(none — SPA without routes)* |
| **Zustand** | Client state management | `useState` in `App.tsx` |
| **MinIO** | S3-compatible object storage | *(none — no file uploads)* |
| **mediasoup / Janus** | SFU for video at scale | WebRTC mesh |
| **@socket.io/redis-adapter** | Horizontal Socket.IO | Single-process Socket.IO |
| **Bull / BullMQ** | Background job queue | *(none)* |
| **Web Push API** | Push notifications | *(none)* |
| **react-virtual** | Virtualized message list | Flat DOM rendering |
| **marked / remark** | Markdown rendering | Plain text messages |
