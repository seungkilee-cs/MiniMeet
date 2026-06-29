# MiniMeet: Professional UI Revamp & Feature Expansion

## Context
MiniMeet has solid functionality but gaps that prevent it from feeling production-ready: no message layout distinction (own vs others), no avatars, ToastSystem built but never wired in, plain text video controls, no loading states, no typing indicators, no screen sharing, and no device selection.

**Design direction: Modern Dark SaaS** — Linear/Vercel-inspired. Neutral dark grays, indigo accent (#6366f1), Inter font for UI, monospace only for IDs/code, no scanlines/grid/neon glows, depth via box-shadow.

**Features: all four** — Typing indicators, Screen sharing, Device picker, User presence in chat.

---

## Phase 1: Design Token & Global Style Overhaul

### What changes in `App.css` and `style/ThemeSystem.css`
- **Fonts**: Import Inter (Google Fonts). Use Inter for all UI text; keep JetBrains Mono only for IDs, code, timestamps
- **Colors** (dark theme):
  - `--color-bg-primary: #0f1117`
  - `--color-bg-secondary: #161b27`
  - `--color-bg-card: #1c2333`
  - `--color-border: rgba(255,255,255,0.08)`
  - `--color-accent: #6366f1` (indigo)
  - `--color-accent-hover: #818cf8`
  - `--color-text-primary: #f1f5f9`
  - `--color-text-muted: #64748b`
  - `--color-success: #22c55e`
  - `--color-danger: #ef4444`
- **Shadows**: `box-shadow: 0 1px 3px rgba(0,0,0,0.4)` instead of neon glows
- **Radius**: `--radius-md: 8px`, `--radius-lg: 12px` (rounder, modern)
- **Remove**: `body::before` grid animation, `.tui-scanline` element in `App.tsx`, neon glow shadow variables
- **Cards**: `background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg)`

---

## Phase 2: UI Component Upgrades (Frontend-only)

### 2.1 — Wire in Toast Notifications
- `ToastProvider` + `ToastContainer` exist in `components/ToastSystem.tsx` — already complete
- `src/index.tsx`: wrap `<App>` in `<ToastProvider>`
- `App.tsx`: replace `setError()` / `setStatus()` with `useToast()` from context
- `App.css`: add `.toast-container` (fixed bottom-right), `.toast` slide-in animation

### 2.2 — User Avatars
- New `src/components/Avatar.tsx`
  - Props: `userId: string`, `username: string`, `size?: number`
  - Color: hash userId to one of 8 palette colors (indigo, violet, rose, amber, emerald, sky, orange, pink)
  - Shows 1–2 initials from username, circle shape
- Use in: message list (left of each message), participant list, video tile labels

### 2.3 — Chat Message Layout (own vs others)
- `ChatRoom.tsx`: compare `message.sender.id === currentUserId`
  - Others: `className="message message-other"` — Avatar left, bubble right of avatar
  - Own: `className="message message-own"` — no avatar, bubble right-aligned with accent-tinted bg
- `style/ChatRoom.css`:
  - `.message-other`: `flex-direction: row; justify-content: flex-start`
  - `.message-own`: `flex-direction: row-reverse; justify-content: flex-end`
  - Bubble backgrounds: `var(--color-bg-card)` for others, `rgba(99,102,241,0.15)` for own
  - Timestamp: `opacity: 0` by default, `opacity: 1` on `.message:hover`

### 2.4 — Loading States
- `AuthSection.tsx`: add `isLoading` state to Get Token button; show spinner SVG while fetching
- `ConnectionSection.tsx`: add `isLoading` states for Connect and Join Room buttons
- `ChatRoom.tsx`: show 4 skeleton rows (animated shimmer) while `messages.length === 0` and history is loading; replace "No messages" empty state with proper empty state

### 2.5 — Video Controls Redesign
- `VideoChatMesh.tsx`: replace all text buttons with icon buttons + `title` tooltip
  - Camera icon (toggle video) — slash overlay when off
  - Mic icon (toggle audio) — slash overlay when muted
  - Phone-off icon (end call) — red background
  - Monitor icon (screen share) — prepared slot for Phase 3.2
  - Gear icon (settings) — opens SettingsModal from Phase 3.3
- `style/VideoChat.css`: `.control-btn` circular 44px buttons, icon fills, active/inactive states

### 2.6 — Header & Welcome Screen
- `App.tsx`: remove `<div className="tui-scanline">` element
- Header: replace plain `<h1>MiniMeet</h1>` with logo mark (simple SVG circle + wordmark)
- Welcome screen: two-column layout — left has value prop copy, right has animated connection steps with checkmarks as user completes each step

---

## Phase 3: New Features (Frontend + minimal backend)

### 3.1 — Typing Indicators
**Backend** (`src/video/video.gateway.ts`):
```
@SubscribeMessage('typing')
handleTyping(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: { roomId: string }) {
  client.to(data.roomId).emit('userTyping', { userId: client.data.user.id, username: client.data.user.username });
}

@SubscribeMessage('stopTyping')
handleStopTyping(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: { roomId: string }) {
  client.to(data.roomId).emit('userStoppedTyping', { userId: client.data.user.id });
}
```

**Frontend** (`services/socket.ts`):
- `emitTyping(roomId)`, `emitStopTyping(roomId)` methods
- `onUserTyping(cb)`, `onUserStoppedTyping(cb)` listeners

**Frontend** (`ChatRoom.tsx`):
- `typingUsers: Map<string, string>` state (userId → username)
- Textarea `onChange`: debounce 500ms, emit typing; clearTimeout → emit stopTyping on silence
- Below input: `"Alice is typing…"` with animated 3-dot pulse, hidden when map empty

### 3.2 — Screen Sharing
**Frontend** (`hooks/useWebRTCMesh.ts`):
- `isScreenSharing: boolean` state
- `startScreenShare()`: `navigator.mediaDevices.getDisplayMedia({ video: true })` → get video track → replace track on all peer connections via `sender.replaceTrack()`; on `track.onended` auto-stop
- `stopScreenShare()`: re-acquire camera via `getUserMedia`, replace tracks back

**Frontend** (`VideoChatMesh.tsx`):
- Monitor icon button calls `startScreenShare()` / `stopScreenShare()`
- Button gets `active` class + different icon when screen sharing

### 3.3 — Device Selection Settings
**New** `src/components/SettingsModal.tsx`:
- Modal with two `<select>` dropdowns: video input (cameras), audio input (mics)
- Populated via `navigator.mediaDevices.enumerateDevices()`
- On save: store selected `deviceId`s in state, pass as props to `useWebRTCMesh`

**Frontend** (`hooks/useWebRTCMesh.ts`):
- Accept optional `videoDeviceId?: string`, `audioDeviceId?: string` props
- Pass as `deviceId` constraints in `getUserMedia` call

**Frontend** (`App.tsx` / `VideoChatMesh.tsx`):
- `showSettings: boolean` state
- Gear icon button in video controls → toggle `SettingsModal`

### 3.4 — User Presence in Chat
**Frontend** (`ChatRoom.tsx`):
- `prevParticipants` ref tracks previous list
- On `participantsUpdate`: diff with previous → for each join, push system message `{ type: 'system', text: 'Alice joined the room', timestamp }` to messages array; same for leaves
- Render: `className="message message-system"` — centered, muted color, no avatar, italic text

---

## Files to Modify

### Frontend
| File | Changes |
|---|---|
| `src/index.tsx` | Wrap with `ToastProvider` |
| `src/App.tsx` | Remove scanline div, `useToast`, welcome redesign, settings state |
| `src/App.css` | Full design token overhaul (colors, fonts, radius, shadows, remove grid/glow) |
| `src/style/ThemeSystem.css` | Replace synthwave tokens with modern dark SaaS tokens |
| `src/components/ChatRoom.tsx` | Own/other layout, avatars, loading skeleton, typing indicator, presence messages |
| `src/components/VideoChatMesh.tsx` | Icon buttons, screen share button, settings gear button |
| `src/components/AuthSection.tsx` | Loading state on Get Token |
| `src/components/ConnectionSection.tsx` | Loading states on Connect + Join |
| `src/hooks/useWebRTCMesh.ts` | `startScreenShare`, `stopScreenShare`, device ID props |
| `src/services/socket.ts` | Typing emitters + listeners |
| `src/style/ChatRoom.css` | Own/other bubble layout, typing indicator, skeleton shimmer, system messages |
| `src/style/VideoChat.css` | Circular icon control buttons |

**New files:**
- `src/components/Avatar.tsx` — initials avatar component
- `src/components/SettingsModal.tsx` — device picker modal

### Backend
| File | Changes |
|---|---|
| `src/video/video.gateway.ts` | Add `typing` + `stopTyping` Socket.IO handlers (~30 lines) |

---

## Verification
1. `./dev_script.sh start` → Docker services up
2. `cd minimeet-server && npm run start:dev`
3. `cd minimeet-client && npm start` → opens localhost:3000
4. Open two tabs, get tokens for two different users → connect both → join same room
5. Verify:
   - Toast appears on errors (not inline)
   - Messages from other user appear left-aligned with avatar; own messages right-aligned
   - Typing in Tab A shows "X is typing…" in Tab B within 500ms
   - Screen share button appears in video controls and works
   - Settings gear opens modal with camera/mic dropdowns
   - Tab B joining shows "X joined the room" system message in chat
   - No neon glows/scanlines/grid in the UI
