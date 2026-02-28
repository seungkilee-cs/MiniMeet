import { IsString, IsNotEmpty, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export enum MessageType {
  TEXT = 'text',
  SYSTEM = 'system',
  ANNOUNCEMENT = 'announcement',
}

export class CreateMessageDto {
  @ApiProperty({ description: 'Message content', maxLength: 500, minLength: 1 })
  @IsString({ message: 'Content must be a string' })
  @IsNotEmpty({ message: 'Message content cannot be empty' })
  @MinLength(1, { message: 'Message too short' })
  @MaxLength(500, { message: 'Message too long (max 500 characters)' })
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;') : value,
  )
  content: string;

  @ApiProperty({ description: 'Target room ID' })
  @IsString({ message: 'Room ID must be a string' })
  @IsNotEmpty({ message: 'Room ID is required' })
  roomId: string;
}
