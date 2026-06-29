import { Socket } from 'socket.io';
import { User } from '../../../users/entities/user.entity';

/**
 * Concrete class (not interface) so it can be used as a parameter type
 * in decorated WebSocket handlers with emitDecoratorMetadata enabled.
 */
export class AuthenticatedSocket extends Socket {
  declare data: {
    user: User;
  };
}
