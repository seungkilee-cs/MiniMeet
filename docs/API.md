# HTTP API reference

Base URL defaults to `http://localhost:3001`.

The React API client stores the token from `POST /auth/token/:userId` in
`localStorage` and sends it as `Authorization: Bearer <token>` on later REST
requests. Some controller routes are currently development/admin style and do
not all enforce HTTP guards; WebSocket events are guarded by `WsAuthGuard`.

## Root

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Returns the basic app service response. |

## Auth

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/token/:userId` | Generate a JWT for an existing user ID and create a Redis session. The current client passes the lobby name value into this route, so local test users should use the ID expected by the client flow or the client should be adjusted with a registration lookup step. |
| `POST` | `/auth/logout` | Invalidate the bearer token from the `Authorization` header. |
| `POST` | `/auth/logout-all/:userId` | Destroy all Redis sessions for a user. |
| `GET` | `/auth/sessions/:userId` | Return count and timestamps for active sessions. |

Example token response:

```json
{
  "access_token": "<jwt>",
  "token_type": "Bearer",
  "expires_in": "24h"
}
```

## Users

| Method | Path | Body/query | Description |
| --- | --- | --- | --- |
| `POST` | `/users` | `{ "email": string, "username": string }` | Create a user. |
| `GET` | `/users` | — | List users. |
| `GET` | `/users/:id` | — | Get one user. |
| `PATCH` | `/users/:id` | `{ "username"?: string, "email"?: string, "isActive"?: boolean }` | Update a user. |
| `DELETE` | `/users/:id` | — | Delete a user and return a success message. |

User objects include `id`, `email`, `username`, `isActive`, and timestamps.

## Rooms

| Method | Path | Body/query | Description |
| --- | --- | --- | --- |
| `POST` | `/rooms` | `{ "name": string, "maxParticipants"?: number }` | Create a room. |
| `GET` | `/rooms` | — | List rooms. |
| `GET` | `/rooms/:id` | — | Get one room. |
| `PATCH` | `/rooms/:id` | `{ "name"?: string, "maxParticipants"?: number }` | Update a room. |
| `DELETE` | `/rooms/:id` | — | Delete a room and return a success message. |
| `POST` | `/rooms/:id/participants` | `{ "userId": string }` | Add a user to a room. |
| `DELETE` | `/rooms/:id/participants/:userId` | — | Remove a user from a room. |
| `GET` | `/rooms/:id/participants` | — | List participants for a room. |

`joinRoom` over Socket.IO can also create a room automatically when the room ID
is not found.

## Messages

| Method | Path | Body/query | Description |
| --- | --- | --- | --- |
| `GET` | `/messages` | — | List messages. |
| `GET` | `/messages/room/:roomId` | `limit?: number` | Get recent messages in a room. Defaults to 50. |
| `GET` | `/messages/:id` | — | Get one message. |

Realtime message creation happens through the Socket.IO `sendMessage` event,
not through a REST `POST /messages` route.

## Search

| Method | Path | Query | Description |
| --- | --- | --- | --- |
| `GET` | `/search/messages` | `q` required, `roomId` optional, `limit` default 50 | Search messages. |
| `GET` | `/search/users` | `q` required, `limit` default 20 | Search users. |
| `GET` | `/search/rooms` | `q` required, `limit` default 20 | Search rooms. |

Missing `q` returns an empty result array and a message explaining that `q` is
required.

Search response shape:

```json
{
  "query": "standup",
  "roomId": "all",
  "resultCount": 1,
  "results": []
}
```

`roomId` is only present on message-search responses.

## Analytics

| Method | Path | Body/query | Description |
| --- | --- | --- | --- |
| `GET` | `/analytics/user/:userId` | `days` default 30 | Return user activity events. |
| `GET` | `/analytics/room/:roomId` | `days` default 30 | Return room analytics. |
| `GET` | `/analytics/call/:callId/quality` | — | Return call quality stats, or a no-data message. |
| `GET` | `/analytics/dashboard` | `days` default 7 | Return dashboard metrics. |
| `POST` | `/analytics/call-metrics` | metrics object | Store call metrics and return success. |

Dashboard response includes totals, active users, event counts by type/day, and
top rooms when data exists.
