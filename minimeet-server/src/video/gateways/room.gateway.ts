import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Inject, UseGuards } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../common/providers/redis-client.provider';
import { RoomsService } from '../../rooms/rooms.service';
import { UsersService } from '../../users/users.service';
import { SocketMappingService } from '../../common/services/socket-mapping.service';
import { WsAuthGuard } from '../../auth/ws-auth.guard';
import { AuthenticatedSocket } from './shared/authenticated-socket.interface';
import { WS_GATEWAY_OPTIONS } from './shared/gateway.constants';

@UseGuards(WsAuthGuard)
@WebSocketGateway(WS_GATEWAY_OPTIONS)
export class RoomGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RoomGateway.name);

  constructor(
    @Inject(REDIS_CLIENT) private readonly redisClient: Redis,
    private readonly roomsService: RoomsService,
    private readonly usersService: UsersService,
    private readonly socketMapping: SocketMappingService,
  ) {}

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  handleConnection(client: Socket) {
    const userId = client.handshake.query.userId as string;
    if (userId) {
      this.logger.log(`Client connected: ${client.id}, User ID: ${userId}`);
    } else {
      this.logger.log(`Client connected: ${client.id}`);
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const user = client.data.user;
    if (!user) {
      this.logger.log(`Unauthenticated client disconnected: ${client.id}`);
      return;
    }
    this.logger.log(`Client disconnected: ${client.id}, User: ${user.username}`);

    try {
      await this.socketMapping.removeUserSocket(user.id);

      const userRooms = await this.roomsService.findRoomsByUserId(user.id);
      for (const room of userRooms) {
        await this.redisClient.srem(`room:${room.id}:users`, user.id);
        const participantIds = await this.redisClient.smembers(`room:${room.id}:users`);
        const participants = await this.enrichParticipants(participantIds);
        this.server.to(room.id).emit('participantsUpdate', { roomId: room.id, participants });
        this.logger.log(`Cleaned up user ${user.username} from room ${room.name}`);
      }
    } catch (error) {
      this.logger.error(`Error during disconnect cleanup: ${(error as Error).message}`);
    }
  }

  // ─── Room Events ──────────────────────────────────────────────────────────

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @MessageBody() data: { roomId: string },
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    const { roomId } = data;

    if (!user) {
      this.logger.error('Join room attempted by unauthenticated user');
      return;
    }

    this.logger.log(`User ${user.username} attempting to join room ${roomId}`);

    try {
      await this.ensureSocketMapping(user.id, client.id);

      const room = await this.roomsService.addUserToRoom(roomId, user.id);
      await client.join(roomId);
      await this.redisClient.sadd(`room:${roomId}:users`, user.id);

      this.logger.log(` User ${user.username} joined room ${room.name}`);

      void client.emit('joinRoomSuccess', {
        roomId,
        roomName: room.name,
        message: `Successfully joined room ${room.name}`,
      });

      const participantIds = await this.redisClient.smembers(`room:${roomId}:users`);
      const participants = await this.enrichParticipants(participantIds);

      void this.server.to(roomId).emit('participantsUpdate', { roomId, participants });
      this.logger.log(` Broadcast participant update to room ${roomId} (${participants.length} members)`);
    } catch (error) {
      this.logger.error(` Error joining room: ${(error as Error).message}`);
      void client.emit('joinRoomError', { roomId, error: (error as Error).message });
    }
  }

  @SubscribeMessage('leaveRoom')
  async handleLeaveRoom(
    @MessageBody() data: { roomId: string },
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    const { roomId } = data;

    if (!user) {
      this.logger.error('Leave room attempted by unauthenticated user');
      return;
    }

    this.logger.log(`User ${user.username} attempting to leave room ${roomId}`);

    try {
      const updatedRoom = await this.roomsService.removeUserFromRoom(roomId, user.id);
      this.logger.log(` User ${user.username} removed from room ${roomId} in database`);

      await this.redisClient.srem(`room:${roomId}:users`, user.id);

      // Notify the leaving client first (while still in the room)
      void client.emit('leaveRoomSuccess', {
        roomId,
        message: `Successfully left room ${updatedRoom.name}`,
      });

      client.leave(roomId);
      this.logger.log(` Socket ${client.id} left Socket.IO room ${roomId}`);

      const participantIds = await this.redisClient.smembers(`room:${roomId}:users`);
      const participants = await this.enrichParticipants(participantIds);
      void this.server.to(roomId).emit('participantsUpdate', { roomId, participants });
      this.logger.log(` Broadcast participant update to room ${roomId} (${participants.length} remaining)`);
    } catch (error) {
      this.logger.error(` Error leaving room: ${(error as Error).message}`);
      void client.emit('leaveRoomError', { roomId, error: (error as Error).message });
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async ensureSocketMapping(userId: string, socketId: string): Promise<void> {
    const existing = await this.socketMapping.getUserSocket(userId);
    if (existing !== socketId) {
      await this.socketMapping.setUserSocket(userId, socketId);
    }
  }

  private async enrichParticipants(
    userIds: string[],
  ): Promise<Array<{ id: string; username: string; email: string }>> {
    if (userIds.length === 0) return [];

    try {
      const users = await this.usersService.findByIds(userIds);
      const userMap = new Map(users.map((u) => [u.id, u]));

      return userIds
        .map((id) => {
          const user = userMap.get(id);
          if (!user) {
            this.logger.warn(`User ${id} not found during participant enrichment`);
            return null;
          }
          return { id: user.id, username: user.username, email: user.email };
        })
        .filter((u): u is { id: string; username: string; email: string } => u !== null);
    } catch (error) {
      this.logger.error(`Error enriching participants: ${(error as Error).message}`);
      return [];
    }
  }
}
