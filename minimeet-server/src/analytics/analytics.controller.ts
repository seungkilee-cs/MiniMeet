import { Controller, Get, Param, Query, Post, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiBody,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth('JWT')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('user/:userId')
  @ApiOperation({ summary: 'Get activity events for a user' })
  @ApiParam({ name: 'userId', description: 'User UUID' })
  @ApiQuery({ name: 'days', required: false, description: 'Lookback window in days (default 30)' })
  @ApiOkResponse({ description: 'User activity events' })
  async getUserActivity(
    @Param('userId') userId: string,
    @Query('days') days?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 30;
    const activity = await this.analyticsService.getUserActivity(
      userId,
      daysNum,
    );

    return {
      userId,
      days: daysNum,
      eventCount: activity.length,
      events: activity,
    };
  }

  @Get('room/:roomId')
  @ApiOperation({ summary: 'Get aggregated analytics for a room' })
  @ApiParam({ name: 'roomId', description: 'Room UUID' })
  @ApiQuery({ name: 'days', required: false, description: 'Lookback window in days (default 30)' })
  @ApiOkResponse({ description: 'Room analytics summary' })
  async getRoomAnalytics(
    @Param('roomId') roomId: string,
    @Query('days') days?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 30;
    return this.analyticsService.getRoomAnalytics(roomId, daysNum);
  }

  @Get('call/:callId/quality')
  @ApiOperation({ summary: 'Get call quality statistics for a specific call' })
  @ApiParam({ name: 'callId', description: 'Call identifier' })
  @ApiOkResponse({ description: 'Call quality metrics' })
  async getCallQuality(@Param('callId') callId: string) {
    const stats = await this.analyticsService.getCallQualityStats(callId);
    
    if (!stats) {
      return {
        callId,
        message: 'No quality data available for this call',
      };
    }

    return stats;
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get dashboard metrics summary' })
  @ApiQuery({ name: 'days', required: false, description: 'Lookback window in days (default 7)' })
  @ApiOkResponse({ description: 'Dashboard metrics' })
  async getDashboard(@Query('days') days?: string) {
    const daysNum = days ? parseInt(days, 10) : 7;
    return this.analyticsService.getDashboardMetrics(daysNum);
  }

  @Post('call-metrics')
  @ApiOperation({ summary: 'Record WebRTC call quality metrics' })
  @ApiBody({ schema: { properties: { callId: { type: 'string' }, userId: { type: 'string' }, roomId: { type: 'string' }, videoStats: { type: 'object' }, audioStats: { type: 'object' }, networkStats: { type: 'object' } }, required: ['callId', 'userId', 'roomId'] } })
  @ApiCreatedResponse({ description: 'Metrics recorded' })
  async recordCallMetrics(@Body() metrics: {
    callId: string;
    userId: string;
    roomId: string;
    videoStats?: Record<string, number>;
    audioStats?: Record<string, number>;
    networkStats?: Record<string, unknown>;
  }) {
    await this.analyticsService.recordCallMetrics(metrics);
    return { success: true, message: 'Metrics recorded' };
  }
}
