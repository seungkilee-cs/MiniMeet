import { Controller, Get, Post, Body, Param, Delete, Patch } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiBody,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { RoomsService } from './rooms.service';

@ApiTags('rooms')
@ApiBearerAuth('JWT')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new room' })
  @ApiBody({ schema: { properties: { name: { type: 'string' }, maxParticipants: { type: 'number' } }, required: ['name'] } })
  @ApiCreatedResponse({ description: 'Room created successfully' })
  async create(
    @Body() createRoomDto: { name: string; maxParticipants?: number },
  ) {
    return this.roomsService.create(
      createRoomDto.name,
      createRoomDto.maxParticipants,
    );
  }

  @Get()
  @ApiOperation({ summary: 'List all rooms' })
  @ApiOkResponse({ description: 'Array of rooms' })
  async findAll() {
    return this.roomsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a room by ID' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiOkResponse({ description: 'Room found' })
  @ApiNotFoundResponse({ description: 'Room not found' })
  async findOne(@Param('id') id: string) {
    return this.roomsService.findOne(id);
  }

  @Post(':id/participants')
  @ApiOperation({ summary: 'Add a participant to a room' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiBody({ schema: { properties: { userId: { type: 'string' } }, required: ['userId'] } })
  @ApiOkResponse({ description: 'Participant added' })
  async addParticipant(
    @Param('id') roomId: string,
    @Body() addParticipantDto: { userId: string },
  ) {
    return this.roomsService.addUserToRoom(roomId, addParticipantDto.userId);
  }

  @Delete(':id/participants/:userId')
  @ApiOperation({ summary: 'Remove a participant from a room' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiParam({ name: 'userId', description: 'User UUID to remove' })
  @ApiOkResponse({ description: 'Participant removed' })
  async removeParticipant(
    @Param('id') roomId: string,
    @Param('userId') userId: string,
  ) {
    return this.roomsService.removeUserFromRoom(roomId, userId);
  }

  @Get(':id/participants')
  @ApiOperation({ summary: 'Get all participants in a room' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiOkResponse({ description: 'List of participants' })
  async getParticipants(@Param('id') roomId: string) {
    return this.roomsService.getRoomParticipants(roomId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a room' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiBody({ schema: { properties: { name: { type: 'string' }, maxParticipants: { type: 'number' } } } })
  @ApiOkResponse({ description: 'Room updated successfully' })
  @ApiNotFoundResponse({ description: 'Room not found' })
  async update(
    @Param('id') id: string,
    @Body() updateRoomDto: { name?: string; maxParticipants?: number },
  ) {
    return this.roomsService.update(id, updateRoomDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a room' })
  @ApiParam({ name: 'id', description: 'Room UUID' })
  @ApiOkResponse({ description: 'Room deleted successfully' })
  @ApiNotFoundResponse({ description: 'Room not found' })
  async remove(@Param('id') id: string) {
    await this.roomsService.remove(id);
    return { message: 'Room deleted successfully' };
  }
}
