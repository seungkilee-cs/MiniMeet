import { Test, TestingModule } from '@nestjs/testing';
import { VideoGateway } from './video.gateway';
import { REDIS_CLIENT } from '../common/providers/redis-client.provider';
import { RoomsService } from '../rooms/rooms.service';
import { MessagesService } from '../messages/messages.service';
import { SocketMappingService } from '../common/services/socket-mapping.service';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { SessionService } from '../common/services/session.service';

describe('VideoGateway', () => {
  let gateway: VideoGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VideoGateway,
        {
          provide: REDIS_CLIENT,
          useValue: {
            sadd: jest.fn(),
            srem: jest.fn(),
            smembers: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: { verifyAsync: jest.fn() },
        },
        {
          provide: SessionService,
          useValue: { getSession: jest.fn(), touchSession: jest.fn() },
        },
        {
          provide: RoomsService,
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            addUserToRoom: jest.fn(),
            removeUserFromRoom: jest.fn(),
            findRoomsByUserId: jest.fn(),
          },
        },
        {
          provide: MessagesService,
          useValue: {
            create: jest.fn(),
            findRecentByRoom: jest.fn(),
          },
        },
        {
          provide: SocketMappingService,
          useValue: {
            getUserSocket: jest.fn(),
            setUserSocket: jest.fn(),
            removeUserSocket: jest.fn(),
          },
        },
        {
          provide: UsersService,
          useValue: { findByIds: jest.fn(), findOne: jest.fn() },
        },
      ],
    }).compile();

    gateway = module.get<VideoGateway>(VideoGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });
});
