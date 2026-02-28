import { Controller, Post, Param, Headers, Get } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiHeader,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('token/:userId')
  @ApiOperation({ summary: 'Generate a JWT token for a user' })
  @ApiParam({ name: 'userId', description: 'The user ID to generate a token for' })
  @ApiCreatedResponse({ description: 'JWT token generated successfully', schema: { properties: { access_token: { type: 'string' }, token_type: { type: 'string' }, expires_in: { type: 'string' } } } })
  async generateToken(@Param('userId') userId: string) {
    try {
      const token = await this.authService.generateToken(userId);
      return {
        access_token: token,
        token_type: 'Bearer',
        expires_in: '24h',
      };
    } catch (error) {
      throw new Error(`Failed to generate token: ${(error as Error).message}`);
    }
  }

  @Post('logout')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Invalidate the current JWT session' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer <token>' })
  @ApiOkResponse({ description: 'Logged out successfully' })
  async logout(@Headers('authorization') authHeader: string) {
    const token = this.extractToken(authHeader);
    if (!token) {
      return { success: false, message: 'No token provided' };
    }

    await this.authService.logout(token);
    return { success: true, message: 'Logged out successfully' };
  }

  @Post('logout-all/:userId')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Invalidate all sessions for a user' })
  @ApiParam({ name: 'userId', description: 'The user ID whose sessions to invalidate' })
  @ApiOkResponse({ description: 'All sessions invalidated' })
  async logoutAll(@Param('userId') userId: string) {
    const count = await this.authService.logoutAllSessions(userId);
    return {
      success: true,
      message: `Logged out from ${count} sessions`,
      sessionsDestroyed: count,
    };
  }

  @Get('sessions/:userId')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Get active sessions for a user' })
  @ApiParam({ name: 'userId', description: 'The user ID to query sessions for' })
  @ApiOkResponse({ description: 'List of active sessions' })
  async getSessions(@Param('userId') userId: string) {
    const sessions = await this.authService.getUserSessions(userId);
    const count = await this.authService.getUserSessionCount(userId);
    return {
      userId,
      sessionCount: count,
      sessions: sessions.map((s) => ({
        username: s.username,
        createdAt: new Date(s.createdAt).toISOString(),
        lastActivity: new Date(s.lastActivity).toISOString(),
      })),
    };
  }

  private extractToken(authHeader: string | undefined): string | null {
    if (!authHeader) return null;
    const [type, token] = authHeader.split(' ');
    return type === 'Bearer' ? token : null;
  }
}
