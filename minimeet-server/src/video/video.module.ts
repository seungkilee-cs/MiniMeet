import { Module } from '@nestjs/common';
import { RoomsModule } from '../rooms/rooms.module';
import { MessagesModule } from '../messages/messages.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { redisClientProvider } from '../common/providers/redis-client.provider';
import { SocketMappingService } from '../common/services/socket-mapping.service';
import { RoomGateway } from './gateways/room.gateway';
import { ChatGateway } from './gateways/chat.gateway';
import { WebRtcGateway } from './gateways/webrtc.gateway';

@Module({
  imports: [RoomsModule, MessagesModule, AuthModule, UsersModule],
  providers: [
    redisClientProvider,
    SocketMappingService,
    RoomGateway,
    ChatGateway,
    WebRtcGateway,
  ],
})
export class VideoModule {}
