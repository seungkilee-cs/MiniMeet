import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { MessagesService } from './messages.service';

@ApiTags('messages')
@ApiBearerAuth('JWT')
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'List all messages' })
  @ApiOkResponse({ description: 'Array of messages' })
  findAll() {
    return this.messagesService.findAll();
  }

  @Get('room/:roomId')
  @ApiOperation({ summary: 'Get recent messages for a room' })
  @ApiParam({ name: 'roomId', description: 'Room UUID' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max number of messages to return (default 50)' })
  @ApiOkResponse({ description: 'Array of messages' })
  findByRoom(@Param('roomId') roomId: string, @Query('limit') limit?: string) {
    const messageLimit = limit ? parseInt(limit, 10) : 50;
    return this.messagesService.findRecentByRoom(roomId, messageLimit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a message by ID' })
  @ApiParam({ name: 'id', description: 'Message UUID' })
  @ApiOkResponse({ description: 'Message found' })
  @ApiNotFoundResponse({ description: 'Message not found' })
  findOne(@Param('id') id: string) {
    return this.messagesService.findOne(id);
  }
}
