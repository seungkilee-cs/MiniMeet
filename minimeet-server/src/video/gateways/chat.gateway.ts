import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { MessagesService } from '../../messages/messages.service';
import { CreateMessageDto, LoadMessageHistoryDto } from '../../messages/dto';
import { WsAuthGuard } from '../../auth/ws-auth.guard';
import { AuthenticatedSocket } from './shared/authenticated-socket.interface';
import { WS_GATEWAY_OPTIONS } from './shared/gateway.constants';

@UseGuards(WsAuthGuard)
@WebSocketGateway(WS_GATEWAY_OPTIONS)
export class ChatGateway {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(private readonly messagesService: MessagesService) {}

  // ─── Chat Events ─────────────────────────────────────────────────────────

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @MessageBody() createMessageDto: CreateMessageDto,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user?.id) {
      this.logger.error('Message send attempted by unauthenticated user');
      void client.emit('messageError', { error: 'User not authenticated' });
      return;
    }

    this.logger.log(`User ${user.username} sending message to room ${createMessageDto.roomId}`);

    try {
      const message = await this.messagesService.create(
        createMessageDto.content,
        user.id,
        createMessageDto.roomId,
      );
      this.logger.log(` Message saved: ${message.id}`);

      const messagePayload = {
        id: message.id,
        content: message.content,
        sender: {
          id: message.sender.id,
          username: message.sender.username,
          email: message.sender.email,
        },
        roomId: createMessageDto.roomId,
        timestamp: message.createdAt,
      };

      this.server.to(createMessageDto.roomId).emit('newMessage', messagePayload);
      this.logger.log(` Message broadcasted to room ${createMessageDto.roomId}`);

      void client.emit('messageSent', {
        messageId: message.id,
        content: message.content,
      });
    } catch (error) {
      this.logger.error(` Error sending message: ${(error as Error).message}`);
      void client.emit('messageError', { error: (error as Error).message });
    }
  }

  @SubscribeMessage('loadMessageHistory')
  async handleLoadMessageHistory(
    @MessageBody() loadHistoryDto: LoadMessageHistoryDto,
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    const user = client.data.user;

    if (!user?.id) {
      this.logger.error('Message history load attempted by unauthenticated user');
      return;
    }

    this.logger.log(`User ${user.username} loading message history for room ${loadHistoryDto.roomId}`);

    try {
      const messages = await this.messagesService.findRecentByRoom(
        loadHistoryDto.roomId,
        loadHistoryDto.limit || 50,
      );

      const formattedMessages = messages.reverse().map((message) => ({
        id: message.id,
        content: message.content,
        sender: {
          id: message.sender.id,
          username: message.sender.username,
          email: message.sender.email,
        },
        roomId: loadHistoryDto.roomId,
        timestamp: message.createdAt,
      }));

      void client.emit('messageHistory', {
        roomId: loadHistoryDto.roomId,
        messages: formattedMessages,
      });
      this.logger.log(` Sent ${formattedMessages.length} messages to ${user.username}`);
    } catch (error) {
      this.logger.error(` Error loading message history: ${(error as Error).message}`);
      void client.emit('messageError', { error: (error as Error).message });
    }
  }
}
