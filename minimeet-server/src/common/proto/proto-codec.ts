import { WsException } from '@nestjs/websockets';

/**
 * Minimal structural contracts satisfied by every ts-proto generated message
 * object (the `export const Foo = { encode, decode, ... }` value).
 */
export interface ProtoEncoder<T> {
  encode(message: T): { finish(): Uint8Array };
}
export interface ProtoDecoder<T> {
  decode(input: Uint8Array, length?: number): T;
}

/** Encode a message to the binary protobuf frame sent over Socket.IO. */
export function encodeProto<T>(codec: ProtoEncoder<T>, message: T): Uint8Array {
  return codec.encode(message).finish();
}

/**
 * Decode a binary frame received from a Socket.IO client into a typed message.
 * Throws a WsException on a non-binary / malformed payload so the gateway does
 * not crash on garbage input.
 */
export function decodeProto<T>(codec: ProtoDecoder<T>, raw: unknown): T {
  try {
    return codec.decode(toBytes(raw));
  } catch (err) {
    if (err instanceof WsException) throw err;
    throw new WsException(
      `Failed to decode protobuf frame: ${(err as Error).message}`,
    );
  }
}

/** Normalize whatever Socket.IO hands us into a Uint8Array. */
function toBytes(raw: unknown): Uint8Array {
  // socket.io delivers binary args as Node Buffer (a Uint8Array subclass).
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  // Defensive: a JSON-serialized Buffer ({ type: 'Buffer', data: [...] }).
  if (
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as { data?: unknown }).data)
  ) {
    return Uint8Array.from((raw as { data: number[] }).data);
  }
  throw new WsException('Expected a binary protobuf frame');
}
