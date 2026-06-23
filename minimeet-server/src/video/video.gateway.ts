// NestJS hooks to run the code when a user connects or disconnects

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
import { Logger, Inject } from '@nestjs/common';
import { RoomsService } from '../rooms/rooms.service';
import { UseGuards } from '@nestjs/common';
import { WsAuthGuard } from '../auth/ws-auth.guard';
import { MessagesService } from '../messages/messages.service';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../common/providers/redis-client.provider';
import { User } from '../users/entities/user.entity';
import { SocketMappingService } from '../common/services/socket-mapping.service';
import { UsersService } from '../users/users.service';
import { encodeProto, decodeProto } from '../common/proto/proto-codec';
import {
  WebRTCOffer,
  WebRTCAnswer,
  IceCandidate,
  HangUp,
  CallRequest,
  CallResponse,
  OfferReceived,
  AnswerReceived,
  IceCandidateReceived,
  CallEnded,
  IncomingCall,
  CallAnswered,
  WebRTCError,
  CallError,
} from '../generated/signaling';
import {
  ChatMessage,
  NewMessage,
  MessageSent,
  MessageError,
  LoadMessageHistory,
  MessageHistory,
} from '../generated/chat';
import {
  JoinRoom,
  LeaveRoom,
  GetRoomParticipants,
  JoinRoomSuccess,
  JoinRoomError,
  LeaveRoomSuccess,
  LeaveRoomError,
  ParticipantsUpdate,
  RoomParticipants,
  RoomParticipantsError,
} from '../generated/room';

interface AuthenticatedSocket extends Socket {
  data: {
    user: User;
  };
}

@UseGuards(WsAuthGuard)
@WebSocketGateway({
  cors: {
    origin:
      process.env.NODE_ENV === 'production'
        ? process.env.CORS_ORIGINS?.split(',') || false
        : '*',
    credentials: true,
  },
})
export class VideoGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private logger: Logger = new Logger('VideoGateway');
  constructor(
    @Inject(REDIS_CLIENT) private redisClient: Redis,
    private readonly roomsService: RoomsService,
    private readonly messagesService: MessagesService,
    private readonly socketMapping: SocketMappingService,
    private readonly usersService: UsersService,
  ) {}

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
    this.logger.log(
      `Client disconnected: ${client.id}, User: ${user.username}`,
    );
    try {
      // Remove socket mapping
      await this.socketMapping.removeUserSocket(user.id);

      const userRooms = await this.roomsService.findRoomsByUserId(user.id);
      for (const room of userRooms) {
        await this.redisClient.srem(`room:${room.id}:users`, user.id);
        const participantIds = await this.redisClient.smembers(
          `room:${room.id}:users`,
        );
        const participants = await this.enrichParticipants(participantIds);
        this.server
          .to(room.id)
          .emit(
            'participantsUpdate',
            encodeProto(ParticipantsUpdate, { roomId: room.id, participants }),
          );
        this.logger.log(
          `Cleaned up user ${user.username} from room ${room.name}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error during disconnect cleanup: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Ensure socket mapping exists for the user
   * Called on first authenticated message to establish mapping
   */
  private async ensureSocketMapping(
    userId: string,
    socketId: string,
  ): Promise<void> {
    const existingSocket = await this.socketMapping.getUserSocket(userId);
    if (existingSocket !== socketId) {
      await this.socketMapping.setUserSocket(userId, socketId);
    }
  }

  /** Convert a TypeORM timestamp (Date or string) to a wire-safe ISO string. */
  private toIso(value: Date | string): string {
    return value instanceof Date
      ? value.toISOString()
      : new Date(value).toISOString();
  }

  /**
   * Validate that both users are in the same room
   * Prevents cross-room signaling attacks
   */
  private async validateRoomMembership(
    senderId: string,
    recipientId: string,
    roomId: string,
  ): Promise<boolean> {
    try {
      const room = await this.roomsService.findOne(roomId);
      const senderInRoom = room.participants.some((p) => p.id === senderId);
      const recipientInRoom = room.participants.some(
        (p) => p.id === recipientId,
      );

      if (!senderInRoom) {
        this.logger.warn(
          `Validation failed: User ${senderId} not in room ${roomId}`,
        );
        return false;
      }

      if (!recipientInRoom) {
        this.logger.warn(
          `Validation failed: User ${recipientId} not in room ${roomId}`,
        );
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(`Room validation error: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Emit a pre-encoded binary frame to a specific user by their socket ID.
   * Returns false if the user is not connected.
   */
  private async emitToUser(
    userId: string,
    event: string,
    payload: Uint8Array,
  ): Promise<boolean> {
    const socketId = await this.socketMapping.getUserSocket(userId);
    if (!socketId) {
      this.logger.warn(`Cannot emit to user ${userId}: not connected`);
      return false;
    }
    this.server.to(socketId).emit(event, payload);
    return true;
  }

  /**
   * Enrich participant IDs with user details (username, email)
   * Converts array of user IDs to array of user objects
   * @param userIds - Array of user ID strings
   * @returns Array of participant objects with id, username, email
   */
  private async enrichParticipants(
    userIds: string[],
  ): Promise<Array<{ id: string; username: string; email: string }>> {
    if (userIds.length === 0) {
      return [];
    }

    try {
      const users = await this.usersService.findByIds(userIds);

      // Create a map for quick lookup
      const userMap = new Map(users.map((u) => [u.id, u]));

      // Map IDs to user objects, filtering out any missing users
      const enrichedParticipants = userIds
        .map((id) => {
          const user = userMap.get(id);
          if (!user) {
            this.logger.warn(
              `User ${id} not found during participant enrichment`,
            );
            return null;
          }
          return {
            id: user.id,
            username: user.username,
            email: user.email,
          };
        })
        .filter((p) => p !== null) as Array<{
        id: string;
        username: string;
        email: string;
      }>;

      return enrichedParticipants;
    } catch (error) {
      this.logger.error(
        `Error enriching participants: ${(error as Error).message}`,
      );
      return [];
    }
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    const { roomId } = decodeProto(JoinRoom, raw);

    this.logger.log(`User ${user.id} attempting to join room ${roomId}`);

    if (!user || !user.id) {
      this.logger.error('Join room attempted by unauthenticated user');
      void client.emit(
        'joinRoomError',
        encodeProto(JoinRoomError, { roomId, error: 'User not authenticated' }),
      );
      return;
    }

    try {
      // 0. Ensure socket mapping exists for WebRTC signaling
      await this.ensureSocketMapping(user.id, client.id);

      // 1. Check if room exists, create if it doesn't
      let room;
      try {
        room = await this.roomsService.findOne(roomId);
      } catch (error) {
        // Room doesn't exist, create it with the requested ID
        this.logger.log(` Room ${roomId} doesn't exist, creating it`);
        room = await this.roomsService.create(
          `Room ${roomId.substring(0, 8)}`,
          10,
          roomId,
        );
        this.logger.log(` Created room ${room.id} with name ${room.name}`);
      }

      // 2. Add user to database
      const updatedRoom = await this.roomsService.addUserToRoom(
        roomId,
        user.id,
      );
      this.logger.log(` User ${user.id} added to room ${roomId} in database`);

      // 2. Then join socket room
      client.join(roomId);
      this.logger.log(` Socket ${client.id} joined Socket.IO room ${roomId}`);

      // 3. Add user to Redis set
      await this.redisClient.sadd(`room:${roomId}:users`, user.id);

      // 4. Send success to the joining client FIRST
      void client.emit(
        'joinRoomSuccess',
        encodeProto(JoinRoomSuccess, {
          roomId,
          message: `Successfully joined room ${updatedRoom.name}`,
        }),
      );
      this.logger.log(` Sent joinRoomSuccess to client ${client.id}`);

      // 5. THEN broadcast to ALL room members (including the new joiner)
      const participantIds = await this.redisClient.smembers(
        `room:${roomId}:users`,
      );
      const participants = await this.enrichParticipants(participantIds);
      void this.server
        .to(roomId)
        .emit(
          'participantsUpdate',
          encodeProto(ParticipantsUpdate, { roomId, participants }),
        );
      this.logger.log(
        ` Broadcast participant update to room ${roomId} (${participants.length} participants)`,
      );
    } catch (error) {
      this.logger.error(` Error joining room: ${(error as Error).message}`);
      this.logger.error(` Stack trace: ${(error as Error).stack}`);
      void client.emit(
        'joinRoomError',
        encodeProto(JoinRoomError, {
          roomId,
          error: (error as Error).message,
        }),
      );
    }
  }

  @SubscribeMessage('leaveRoom')
  async handleLeaveRoom(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    const { roomId } = decodeProto(LeaveRoom, raw);

    if (!user) {
      this.logger.error('Leave room attempted by unauthenticated user');
      return;
    }

    this.logger.log(`User ${user.username} attempting to leave room ${roomId}`);

    try {
      // 1. Remove from database first
      const updatedRoom = await this.roomsService.removeUserFromRoom(
        roomId,
        user.id,
      );
      this.logger.log(
        ` User ${user.username} removed from room ${roomId} in database`,
      );

      // 2. Remove user from Redis set
      await this.redisClient.srem(`room:${roomId}:users`, user.id);

      // 3. Send success to the leaving client FIRST (while still in room)
      void client.emit(
        'leaveRoomSuccess',
        encodeProto(LeaveRoomSuccess, {
          roomId,
          message: `Successfully left room ${updatedRoom.name}`,
        }),
      );

      // 4. Leave socket room
      client.leave(roomId);
      this.logger.log(` Socket ${client.id} left Socket.IO room ${roomId}`);

      // 5. THEN broadcast updated participants to remaining members
      const participantIds = await this.redisClient.smembers(
        `room:${roomId}:users`,
      );
      const participants = await this.enrichParticipants(participantIds);
      void this.server
        .to(roomId)
        .emit(
          'participantsUpdate',
          encodeProto(ParticipantsUpdate, { roomId, participants }),
        );
      this.logger.log(
        ` Broadcast participant update to room ${roomId} (${participants.length} remaining)`,
      );
    } catch (error) {
      this.logger.error(` Error leaving room: ${(error as Error).message}`);
      void client.emit(
        'leaveRoomError',
        encodeProto(LeaveRoomError, {
          roomId,
          error: (error as Error).message,
        }),
      );
    }
  }

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    if (!user || !user.id) {
      this.logger.error('Message send attempted by unauthenticated user');
      void client.emit(
        'messageError',
        encodeProto(MessageError, { error: 'User not authenticated' }),
      );
      return;
    }

    const dto = decodeProto(ChatMessage, raw);
    const content = (dto.content ?? '').trim();

    // Validation previously enforced by the global ValidationPipe on
    // CreateMessageDto (content 1-500 chars, roomId required).
    if (!content || content.length > 500 || !dto.roomId) {
      void client.emit(
        'messageError',
        encodeProto(MessageError, {
          error: 'Message content must be 1-500 characters and include a room',
        }),
      );
      return;
    }

    this.logger.log(
      `User ${user.username} sending message to room ${dto.roomId}`,
    );
    try {
      const message = await this.messagesService.create(
        content,
        user.id,
        dto.roomId,
      );
      this.logger.log(` Message saved: ${message.id}`);

      this.server.to(dto.roomId).emit(
        'newMessage',
        encodeProto(NewMessage, {
          id: message.id,
          content: message.content,
          sender: {
            id: message.sender.id,
            username: message.sender.username,
            email: message.sender.email,
          },
          roomId: dto.roomId,
          timestamp: this.toIso(message.createdAt),
        }),
      );
      this.logger.log(` Message broadcasted to room ${dto.roomId}`);
      void client.emit(
        'messageSent',
        encodeProto(MessageSent, {
          messageId: message.id,
          content: message.content,
        }),
      );
    } catch (error) {
      this.logger.error(` Error sending message: ${(error as Error).message}`);
      void client.emit(
        'messageError',
        encodeProto(MessageError, { error: (error as Error).message }),
      );
    }
  }

  @SubscribeMessage('loadMessageHistory')
  async handleLoadMessageHistory(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;
    if (!user || !user.id) {
      this.logger.error(
        'Message history load attempted by unauthenticated user',
      );
      return;
    }

    const dto = decodeProto(LoadMessageHistory, raw);
    this.logger.log(
      `User ${user.username} loading message history for room ${dto.roomId}`,
    );
    try {
      const messages = await this.messagesService.findRecentByRoom(
        dto.roomId,
        dto.limit || 50,
      );

      const formattedMessages = messages.reverse().map((message) => ({
        id: message.id,
        content: message.content,
        sender: {
          id: message.sender.id,
          username: message.sender.username,
          email: message.sender.email,
        },
        roomId: dto.roomId,
        timestamp: this.toIso(message.createdAt),
      }));

      void client.emit(
        'messageHistory',
        encodeProto(MessageHistory, {
          roomId: dto.roomId,
          messages: formattedMessages,
        }),
      );
      this.logger.log(
        ` Sent ${formattedMessages.length} messages to ${user.username}`,
      );
    } catch (error) {
      this.logger.error(
        ` Error loading message history: ${(error as Error).message}`,
      );
      void client.emit(
        'messageError',
        encodeProto(MessageError, { error: (error as Error).message }),
      );
    }
  }

  @SubscribeMessage('webrtc-call-user')
  async handleCallUser(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC call attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(CallRequest, raw);
    this.logger.log(
      ` User ${user.username} calling user ${data.toUserId} in room ${data.roomId}`,
    );

    // Verify both users are in the same room
    try {
      const room = await this.roomsService.findOne(data.roomId);
      const userInRoom = room.participants.some((p) => p.id === user.id);
      const targetInRoom = room.participants.some(
        (p) => p.id === data.toUserId,
      );

      if (!userInRoom || !targetInRoom) {
        client.emit(
          'webrtc-call-error',
          encodeProto(CallError, {
            error: 'Users must be in the same room to start video call',
          }),
        );
        return;
      }

      // Forward call request to target user
      this.server.to(data.roomId).emit(
        'webrtc-incoming-call',
        encodeProto(IncomingCall, {
          fromUserId: user.id,
          fromUsername: user.username,
          toUserId: data.toUserId,
          roomId: data.roomId,
        }),
      );

      this.logger.log(` Call request forwarded to user ${data.toUserId}`);
    } catch (error) {
      this.logger.error(` Error in call user: ${(error as Error).message}`);
      client.emit(
        'webrtc-call-error',
        encodeProto(CallError, { error: 'Failed to initiate call' }),
      );
    }
  }

  @SubscribeMessage('webrtc-answer-call')
  handleAnswerCall(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC answer attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(CallResponse, raw);
    this.logger.log(
      ` User ${user.username} ${data.accepted ? 'accepted' : 'rejected'} call from ${data.fromUserId}`,
    );

    // Forward response to caller
    this.server.to(data.roomId).emit(
      'webrtc-call-answered',
      encodeProto(CallAnswered, {
        fromUserId: data.fromUserId,
        toUserId: user.id,
        toUsername: user.username,
        roomId: data.roomId,
        accepted: data.accepted,
      }),
    );
  }

  @SubscribeMessage('get-room-participants')
  async handleGetRoomParticipants(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('Get participants attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(GetRoomParticipants, raw);
    try {
      const room = await this.roomsService.findOne(data.roomId);

      // Check if user is in the room
      const userInRoom = room.participants.some((p) => p.id === user.id);
      if (!userInRoom) {
        client.emit(
          'room-participants-error',
          encodeProto(RoomParticipantsError, {
            error: 'You are not in this room',
          }),
        );
        return;
      }

      // Get socket IDs for all participants
      const participantsWithSockets = await Promise.all(
        room.participants
          .filter((p) => p.id !== user.id) // Exclude self
          .map(async (p) => ({
            id: p.id,
            username: p.username,
            email: p.email,
            socketId: await this.socketMapping.getUserSocket(p.id),
          })),
      );

      // Filter out participants who are not connected
      const connectedParticipants = participantsWithSockets
        .filter((p) => p.socketId !== null)
        .map((p) => ({
          id: p.id,
          username: p.username,
          email: p.email,
          socketId: p.socketId ?? undefined,
        }));

      this.logger.log(
        ` Room ${data.roomId} has ${connectedParticipants.length} connected participants (excluding ${user.username})`,
      );

      client.emit(
        'room-participants',
        encodeProto(RoomParticipants, {
          roomId: data.roomId,
          participants: connectedParticipants,
        }),
      );
    } catch (error) {
      this.logger.error(
        ` Error getting room participants: ${(error as Error).message}`,
      );
      client.emit(
        'room-participants-error',
        encodeProto(RoomParticipantsError, {
          error: 'Failed to get room participants',
        }),
      );
    }
  }

  @SubscribeMessage('webrtc-offer')
  async handleWebRTCOffer(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC offer attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(WebRTCOffer, raw);
    this.logger.log(
      ` [MESH] WebRTC offer from ${user.username} to ${data.toUserId}`,
    );

    // Validate both users are in the same room
    const isValid = await this.validateRoomMembership(
      user.id,
      data.toUserId,
      data.roomId,
    );

    if (!isValid) {
      client.emit(
        'webrtc-validation-error',
        encodeProto(WebRTCError, {
          error: 'Both users must be in the same room',
          event: 'webrtc-offer',
        }),
      );
      return;
    }

    // Forward offer to target user only (targeted emission)
    const sent = await this.emitToUser(
      data.toUserId,
      'webrtc-offer-received',
      encodeProto(OfferReceived, {
        sdp: data.sdp,
        toUserId: data.toUserId,
        roomId: data.roomId,
        fromUserId: user.id,
        fromUsername: user.username,
      }),
    );

    if (!sent) {
      client.emit(
        'webrtc-error',
        encodeProto(WebRTCError, {
          error: 'Target user not connected',
          event: 'webrtc-offer',
        }),
      );
    }
  }

  @SubscribeMessage('webrtc-answer')
  async handleWebRTCAnswer(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC answer attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(WebRTCAnswer, raw);
    this.logger.log(
      ` [MESH] WebRTC answer from ${user.username} to ${data.toUserId}`,
    );

    // Validate both users are in the same room
    const isValid = await this.validateRoomMembership(
      user.id,
      data.toUserId,
      data.roomId,
    );

    if (!isValid) {
      client.emit(
        'webrtc-validation-error',
        encodeProto(WebRTCError, {
          error: 'Both users must be in the same room',
          event: 'webrtc-answer',
        }),
      );
      return;
    }

    // Forward answer to target user only (targeted emission)
    const sent = await this.emitToUser(
      data.toUserId,
      'webrtc-answer-received',
      encodeProto(AnswerReceived, {
        sdp: data.sdp,
        toUserId: data.toUserId,
        roomId: data.roomId,
        fromUserId: user.id,
        fromUsername: user.username,
      }),
    );

    if (!sent) {
      client.emit(
        'webrtc-error',
        encodeProto(WebRTCError, {
          error: 'Target user not connected',
          event: 'webrtc-answer',
        }),
      );
    }
  }

  @SubscribeMessage('webrtc-ice-candidate')
  async handleICECandidate(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('ICE candidate from unauthenticated user');
      return;
    }

    const data = decodeProto(IceCandidate, raw);
    this.logger.log(
      ` [MESH] ICE candidate from ${user.username} to ${data.toUserId}`,
    );

    // Validate both users are in the same room
    const isValid = await this.validateRoomMembership(
      user.id,
      data.toUserId,
      data.roomId,
    );

    if (!isValid) {
      client.emit(
        'webrtc-validation-error',
        encodeProto(WebRTCError, {
          error: 'Both users must be in the same room',
          event: 'webrtc-ice-candidate',
        }),
      );
      return;
    }

    // Forward ICE candidate to target user only (targeted emission)
    const sent = await this.emitToUser(
      data.toUserId,
      'webrtc-ice-candidate-received',
      encodeProto(IceCandidateReceived, {
        candidate: data.candidate,
        sdpMid: data.sdpMid,
        sdpMLineIndex: data.sdpMLineIndex,
        toUserId: data.toUserId,
        roomId: data.roomId,
        fromUserId: user.id,
      }),
    );

    if (!sent) {
      client.emit(
        'webrtc-error',
        encodeProto(WebRTCError, {
          error: 'Target user not connected',
          event: 'webrtc-ice-candidate',
        }),
      );
    }
  }

  @SubscribeMessage('webrtc-hang-up')
  async handleHangUp(
    @MessageBody() raw: unknown,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('Hang up attempted by unauthenticated user');
      return;
    }

    const data = decodeProto(HangUp, raw);
    this.logger.log(
      ` User ${user.username} hanging up call with ${data.toUserId}`,
    );

    // Validate both users are in the same room
    const isValid = await this.validateRoomMembership(
      user.id,
      data.toUserId,
      data.roomId,
    );

    if (!isValid) {
      client.emit(
        'webrtc-validation-error',
        encodeProto(WebRTCError, {
          error: 'Both users must be in the same room',
          event: 'webrtc-hang-up',
        }),
      );
      return;
    }

    // Notify other user of hang up (targeted emission)
    const sent = await this.emitToUser(
      data.toUserId,
      'webrtc-call-ended',
      encodeProto(CallEnded, {
        fromUserId: user.id,
        toUserId: data.toUserId,
        roomId: data.roomId,
      }),
    );

    if (!sent) {
      // User may have already disconnected, log but don't error
      this.logger.log(
        `Could not notify ${data.toUserId} of hang up - not connected`,
      );
    }
  }
}
