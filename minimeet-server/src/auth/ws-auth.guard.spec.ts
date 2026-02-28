import { WsAuthGuard } from './ws-auth.guard';
import { JwtService } from '@nestjs/jwt';

describe('WsAuthGuard', () => {
  let guard: WsAuthGuard;

  beforeEach(() => {
    const jwtService = new JwtService({ secret: 'test' });
    // WsAuthGuard requires JwtService + SessionService
    const mockSessionService = {
      validateSession: jest.fn().mockResolvedValue(true),
    } as never;
    guard = new WsAuthGuard(jwtService, mockSessionService);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });
});
