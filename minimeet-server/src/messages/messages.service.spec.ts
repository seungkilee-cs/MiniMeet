import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MessagesService } from './messages.service';
import { Message } from './entities/message.entity';
import { UsersService } from '../users/users.service';
import { RoomsService } from '../rooms/rooms.service';
import { SearchService } from '../search/search.service';

describe('MessagesService', () => {
  let service: MessagesService;

  const mockMessageRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    delete: jest.fn(),
  };

  const mockUsersService = {
    findOne: jest.fn(),
  };

  const mockRoomsService = {
    findOne: jest.fn(),
  };

  const mockSearchService = {
    indexMessage: jest.fn().mockResolvedValue(undefined),
    searchMessages: jest.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: getRepositoryToken(Message), useValue: mockMessageRepository },
        { provide: UsersService, useValue: mockUsersService },
        { provide: RoomsService, useValue: mockRoomsService },
        { provide: SearchService, useValue: mockSearchService },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create and save a message', async () => {
      const mockUser = { id: 'user-1', username: 'alice' };
      const mockRoom = { id: 'room-1', name: 'general' };
      const mockMessage = {
        id: 'msg-1',
        content: 'Hello',
        sender: mockUser,
        room: mockRoom,
        createdAt: new Date(),
      };

      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockRoomsService.findOne.mockResolvedValue(mockRoom);
      mockMessageRepository.create.mockReturnValue(mockMessage);
      mockMessageRepository.save.mockResolvedValue(mockMessage);

      const result = await service.create('Hello', 'user-1', 'room-1');

      expect(mockMessageRepository.create).toHaveBeenCalled();
      expect(mockMessageRepository.save).toHaveBeenCalled();
      expect(result).toEqual(mockMessage);
    });
  });
});
