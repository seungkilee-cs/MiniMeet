import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { RoomsService } from '../../rooms/rooms.service';
import { SocketMappingService } from '../../common/services/socket-mapping.service';
import { WsAuthGuard } from '../../auth/ws-auth.guard';
import { AuthenticatedSocket } from './shared/authenticated-socket.interface';
import { WS_GATEWAY_OPTIONS } from './shared/gateway.constants';
import type {
  WebRTCOffer,
  WebRTCAnswer,
  ICECandidate,
  VideoCallRequest,
  VideoCallResponse,
} from '../../webrtc/dto/webrtc.dto';

@UseGuards(WsAuthGuard)
@WebSocketGateway(WS_GATEWAY_OPTIONS)
export class WebRtcGateway {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebRtcGateway.name);

  constructor(
    private readonly roomsService: RoomsService,
    private readonly socketMapping: SocketMappingService,
  ) {}

  // ─── Call Signaling ───────────────────────────────────────────────────────

  @SubscribeMessage('webrtc-call-user')
  async handleCallUser(
    @MessageBody() data: VideoCallRequest,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC call attempted by unauthenticated user');
      return;
    }

    this.logger.log(` User ${user.username} calling user ${data.toUserId} in room ${data.roomId}`);

    try {
      const room = await this.roomsService.findOne(data.roomId);
      const userInRoom = room.participants.some((p) => p.id === user.id);
      const targetInRoom = room.participants.some((p) => p.id === data.toUserId);

      if (!userInRoom || !targetInRoom) {
        client.emit('webrtc-call-error', {
          error: 'Users must be in the same room to start video call',
        });
        return;
      }

      const sent = await this.emitToUser(data.toUserId, 'webrtc-incoming-call', {
        fromUserId: user.id,
        roomId: data.roomId,
      });

      if (!sent) {
        client.emit('webrtc-call-error', {
          error: 'Target user is not connected',
        });
      }
    } catch (error) {
      this.logger.error(` Error initiating call: ${(error as Error).message}`);
      client.emit('webrtc-call-error', { error: (error as Error).message });
    }
  }

  @SubscribeMessage('webrtc-call-response')
  async handleCallResponse(
    @MessageBody() data: VideoCallResponse,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC call response from unauthenticated user');
      return;
    }

    this.logger.log(` User ${user.username} ${data.accepted ? 'accepted' : 'rejected'} call from ${data.fromUserId}`);

    await this.emitToUser(data.fromUserId, 'webrtc-call-response', {
      ...data,
      toUserId: user.id,
    });
  }

  // ─── SDP Negotiation ──────────────────────────────────────────────────────

  @SubscribeMessage('webrtc-offer')
  async handleOffer(
    @MessageBody() data: WebRTCOffer,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC offer from unauthenticated user');
      return;
    }

    this.logger.log(` [MESH] Offer from ${user.username} to ${data.toUserId}`);

    const isValid = await this.validateRoomMembership(user.id, data.toUserId, data.roomId);
    if (!isValid) {
      client.emit('webrtc-validation-error', {
        error: 'Both users must be in the same room',
        event: 'webrtc-offer',
      });
      return;
    }

    const sent = await this.emitToUser(data.toUserId, 'webrtc-offer-received', {
      ...data,
      fromUserId: user.id,
    });

    if (!sent) {
      client.emit('webrtc-error', { error: 'Target user not connected', event: 'webrtc-offer' });
    }
  }

  @SubscribeMessage('webrtc-answer')
  async handleAnswer(
    @MessageBody() data: WebRTCAnswer,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('WebRTC answer from unauthenticated user');
      return;
    }

    this.logger.log(` [MESH] Answer from ${user.username} to ${data.toUserId}`);

    const isValid = await this.validateRoomMembership(user.id, data.toUserId, data.roomId);
    if (!isValid) {
      client.emit('webrtc-validation-error', {
        error: 'Both users must be in the same room',
        event: 'webrtc-answer',
      });
      return;
    }

    const sent = await this.emitToUser(data.toUserId, 'webrtc-answer-received', {
      ...data,
      fromUserId: user.id,
    });

    if (!sent) {
      client.emit('webrtc-error', { error: 'Target user not connected', event: 'webrtc-answer' });
    }
  }

  // ─── ICE Candidates ──────────────────────────────────────────────────────

  @SubscribeMessage('webrtc-ice-candidate')
  async handleICECandidate(
    @MessageBody() data: ICECandidate,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('ICE candidate from unauthenticated user');
      return;
    }

    this.logger.log(` [MESH] ICE candidate from ${user.username} to ${data.toUserId}`);

    const isValid = await this.validateRoomMembership(user.id, data.toUserId, data.roomId);
    if (!isValid) {
      client.emit('webrtc-validation-error', {
        error: 'Both users must be in the same room',
        event: 'webrtc-ice-candidate',
      });
      return;
    }

    const sent = await this.emitToUser(data.toUserId, 'webrtc-ice-candidate-received', {
      ...data,
      fromUserId: user.id,
    });

    if (!sent) {
      client.emit('webrtc-error', {
        error: 'Target user not connected',
        event: 'webrtc-ice-candidate',
      });
    }
  }

  // ─── Hang Up ─────────────────────────────────────────────────────────────

  @SubscribeMessage('webrtc-hang-up')
  async handleHangUp(
    @MessageBody() data: { toUserId: string; roomId: string },
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user) {
      this.logger.error('Hang up attempted by unauthenticated user');
      return;
    }

    this.logger.log(` User ${user.username} hanging up call with ${data.toUserId}`);

    const isValid = await this.validateRoomMembership(user.id, data.toUserId, data.roomId);
    if (!isValid) {
      client.emit('webrtc-validation-error', {
        error: 'Both users must be in the same room',
        event: 'webrtc-hang-up',
      });
      return;
    }

    const sent = await this.emitToUser(data.toUserId, 'webrtc-call-ended', {
      fromUserId: user.id,
      toUserId: data.toUserId,
      roomId: data.roomId,
    });

    if (!sent) {
      this.logger.log(`Could not notify ${data.toUserId} of hang up — not connected`);
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private async validateRoomMembership(
    senderId: string,
    recipientId: string,
    roomId: string,
  ): Promise<boolean> {
    try {
      const room = await this.roomsService.findOne(roomId);
      const senderInRoom = room.participants.some((p) => p.id === senderId);
      const recipientInRoom = room.participants.some((p) => p.id === recipientId);

      if (!senderInRoom) {
        this.logger.warn(`Validation failed: User ${senderId} not in room ${roomId}`);
        return false;
      }
      if (!recipientInRoom) {
        this.logger.warn(`Validation failed: User ${recipientId} not in room ${roomId}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Room validation error: ${(error as Error).message}`);
      return false;
    }
  }

  private async emitToUser(
    userId: string,
    event: string,
    data: Record<string, unknown>,
  ): Promise<boolean> {
    const socketId = await this.socketMapping.getUserSocket(userId);
    if (!socketId) {
      this.logger.warn(`Cannot emit to user ${userId}: not connected`);
      return false;
    }
    this.server.to(socketId).emit(event, data);
    return true;
  }
}
