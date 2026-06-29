# Operations

## Local infrastructure

`docker-compose.yml` runs only infrastructure services. Run the backend and
frontend with npm in separate terminals.

```bash
docker-compose up -d

docker-compose logs -f mysql redis mongodb elasticsearch

docker-compose down
```

Destructive local reset:

```bash
docker-compose down -v
```

## Production configuration

Backend:

- Set `NODE_ENV=production`.
- Set a strong 32+ character `JWT_SECRET` and rotate it intentionally.
- Set `CORS_ORIGINS=https://app.example.com,https://www.example.com`.
- Disable public database ports; connect through private networking.
- Keep TypeORM `synchronize` disabled and manage schema changes explicitly.
- Use managed Redis/MongoDB/MySQL/Elasticsearch or durable volumes/backups.
- Terminate TLS at a reverse proxy/load balancer and forward WebSocket upgrades.

Frontend:

- Set `REACT_APP_API_URL` and `REACT_APP_SOCKET_URL` to the public backend
  origin.
- Use HTTPS. Browser media APIs and production WebRTC flows require a secure
  context except on localhost.
- Configure TURN for internet-facing calls.

## Build and run

Backend:

```bash
cd minimeet-server
npm ci
npm run build
npm run start:prod
```

Frontend:

```bash
cd minimeet-client
npm ci
npm run build
```

Serve `minimeet-client/build/` from a static host or CDN.

## Security checklist

- [ ] Use HTTPS for frontend, API, and Socket.IO.
- [ ] Restrict CORS to trusted production origins.
- [ ] Store secrets in a secret manager; do not commit `.env` files.
- [ ] Use a strong `JWT_SECRET` and consider a separate `SESSION_SECRET`.
- [ ] Put Redis, MySQL, MongoDB, and Elasticsearch on private networks.
- [ ] Add HTTP guards/roles before exposing admin CRUD routes publicly.
- [ ] Add rate limiting for auth, search, analytics, and write endpoints.
- [ ] Validate and sanitize all user-generated content.
- [ ] Disable TypeORM synchronize in production.
- [ ] Monitor dependency advisories and rebuild images regularly.

## Troubleshooting

### Backend fails at startup

- Check `minimeet-server/.env` exists.
- Verify `JWT_SECRET` is 32+ characters.
- Verify `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_NAME` match MySQL.
- Verify Redis variables are present; the Redis provider requires host and port.

### Socket connects but room actions fail

- Confirm the client obtained a token through `POST /auth/token/:userId` and that the value sent by the client exists as a user ID in MySQL.
- Check Redis is reachable; sessions and socket maps depend on it.
- Inspect backend logs for `authError`, guard failures, or protobuf decode
  errors.

### Chat or participants duplicate in the UI

- Check whether listeners are registered more than once after reconnects.
- Verify component cleanup removes Socket.IO listeners for the exact event names.

### Signaling succeeds but video never appears

- Test on the same LAN/localhost to separate app bugs from NAT traversal.
- Configure a TURN relay with `REACT_APP_TURN_URL`, username, and credential.
- Confirm HTTPS is used outside localhost.
- Inspect browser WebRTC internals for ICE candidate pair failures.

### Elasticsearch search returns empty results

- Verify Elasticsearch is reachable at `ELASTICSEARCH_URL`.
- Confirm documents are indexed for the target entity/message data.
- Check query spelling and `limit` values.

## Observability

The current app logs key events through NestJS `Logger` and browser console
messages. Analytics endpoints can expose activity and call-metric summaries when
MongoDB contains data. Dedicated health endpoints are not currently implemented;
use process/container checks and lightweight requests such as `GET /` until
health routes are added.
