import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiOkResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { SearchService } from './search.service';

@ApiTags('search')
@ApiBearerAuth('JWT')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get('messages')
  @ApiOperation({ summary: 'Full-text search across messages' })
  @ApiQuery({ name: 'q', description: 'Search query string' })
  @ApiQuery({ name: 'roomId', required: false, description: 'Limit results to a specific room' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 50)' })
  @ApiOkResponse({ description: 'Search results' })
  async searchMessages(
    @Query('q') query: string,
    @Query('roomId') roomId?: string,
    @Query('limit') limit?: string,
  ) {
    if (!query) {
      return {
        results: [],
        message: 'Query parameter "q" is required',
      };
    }

    const limitNum = limit ? parseInt(limit, 10) : 50;
    const results = await this.searchService.searchMessages(
      query,
      roomId,
      limitNum,
    );

    return {
      query,
      roomId: roomId || 'all',
      resultCount: results.length,
      results,
    };
  }

  @Get('users')
  @ApiOperation({ summary: 'Full-text search across users' })
  @ApiQuery({ name: 'q', description: 'Search query string' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 20)' })
  @ApiOkResponse({ description: 'Search results' })
  async searchUsers(
    @Query('q') query: string,
    @Query('limit') limit?: string,
  ) {
    if (!query) {
      return {
        results: [],
        message: 'Query parameter "q" is required',
      };
    }

    const limitNum = limit ? parseInt(limit, 10) : 20;
    const results = await this.searchService.searchUsers(query, limitNum);

    return {
      query,
      resultCount: results.length,
      results,
    };
  }

  @Get('rooms')
  @ApiOperation({ summary: 'Full-text search across rooms' })
  @ApiQuery({ name: 'q', description: 'Search query string' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 20)' })
  @ApiOkResponse({ description: 'Search results' })
  async searchRooms(
    @Query('q') query: string,
    @Query('limit') limit?: string,
  ) {
    if (!query) {
      return {
        results: [],
        message: 'Query parameter "q" is required',
      };
    }

    const limitNum = limit ? parseInt(limit, 10) : 20;
    const results = await this.searchService.searchRooms(query, limitNum);

    return {
      query,
      resultCount: results.length,
      results,
    };
  }
}
