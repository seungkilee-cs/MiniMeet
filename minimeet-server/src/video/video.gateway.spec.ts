import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { RoomGateway } from './gateways/room.gateway';
import { ChatGateway } from './gateways/chat.gateway';
import { WebRtcGateway } from './gateways/webrtc.gateway';
import { RoomsService } from '../rooms/rooms.service';
import { MessagesService } from '../messages/messages.service';
import { UsersService } from '../users/users.service';
import { SocketMappingService } from '../common/services/socket-mapping.service';
import { SessionService } from '../common/services/session.service';
import { REDIS_CLIENT } from '../common/providers/redis-client.provider';

const mockRoomsService = {
  findOne: jest.fn(),
  addUserToRoom: jest.fn(),
  removeUserFromRoom: jest.fn(),
  findRoomsByUserId: jest.fn().mockResolvedValue([]),
};

const mockMessagesService = {
  create: jest.fn(),
  findRecentByRoom: jest.fn().mockResolvedValue([]),
};

const mockUsersService = {
  findByIds: jest.fn().mockResolvedValue([]),
};

const mockSocketMapping = {
  getUserSocket: jest.fn().mockResolvedValue(null),
  setUserSocket: jest.fn().mockResolvedValue(undefined),
  removeUserSocket: jest.fn().mockResolvedValue(undefined),
};

const mockRedis = {
  sadd: jest.fn().mockResolvedValue(1),
  srem: jest.fn().mockResolvedValue(1),
  smembers: jest.fn().mockResolvedValue([]),
};

describe('Gateway suite', () => {
  let roomGateway: RoomGateway;
  let chatGateway: ChatGateway;
  let webRtcGateway: WebRtcGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomGateway,
        ChatGateway,
        WebRtcGateway,
        { provide: RoomsService, useValue: mockRoomsService },
        { provide: MessagesService, useValue: mockMessagesService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: SocketMappingService, useValue: mockSocketMapping },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: JwtService, useValue: { verifyAsync: jest.fn() } },
        { provide: SessionService, useValue: { validateSession: jest.fn() } },
      ],
    }).compile();

    roomGateway = module.get<RoomGateway>(RoomGateway);
    chatGateway = module.get<ChatGateway>(ChatGateway);
    webRtcGateway = module.get<WebRtcGateway>(WebRtcGateway);
    jest.clearAllMocks();
  });

  it('RoomGateway should be defined', () => {
    expect(roomGateway).toBeDefined();
  });

  it('ChatGateway should be defined', () => {
    expect(chatGateway).toBeDefined();
  });

  it('WebRtcGateway should be defined', () => {
    expect(webRtcGateway).toBeDefined();
  });
});
