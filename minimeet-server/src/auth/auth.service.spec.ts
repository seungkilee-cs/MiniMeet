import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { SessionService } from '../common/services/session.service';
import { UsersService } from '../users/users.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockJwtService = {
    signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
    verifyAsync: jest.fn().mockResolvedValue({ sub: 'user-1' }),
  };

  const mockSessionService = {
    createSession: jest.fn().mockResolvedValue(undefined),
    validateSession: jest.fn().mockResolvedValue(true),
    deleteSession: jest.fn().mockResolvedValue(undefined),
  };

  const mockUsersService = {
    findOne: jest.fn().mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      email: 'alice@example.com',
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: JwtService, useValue: mockJwtService },
        { provide: SessionService, useValue: mockSessionService },
        { provide: UsersService, useValue: mockUsersService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateToken', () => {
    it('should look up the user, sign a JWT, and create a Redis session', async () => {
      const token = await service.generateToken('user-1');

      expect(mockUsersService.findOne).toHaveBeenCalledWith('user-1');
      expect(mockJwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'user-1', username: 'alice' }),
      );
      expect(mockSessionService.createSession).toHaveBeenCalledWith(
        'signed-jwt-token',
        expect.objectContaining({ userId: 'user-1' }),
      );
      expect(token).toBe('signed-jwt-token');
    });
  });
});
