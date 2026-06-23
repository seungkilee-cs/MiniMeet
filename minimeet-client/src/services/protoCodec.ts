// Thin wrappers around ts-proto generated codecs for sending/receiving
// Protocol Buffer binary frames over Socket.IO.

export interface ProtoEncoder<T> {
  encode(message: T): { finish(): Uint8Array };
}
export interface ProtoDecoder<T> {
  decode(input: Uint8Array, length?: number): T;
}

/** Encode a message to the binary frame emitted over Socket.IO. */
export function encode<T>(codec: ProtoEncoder<T>, message: T): Uint8Array {
  return codec.encode(message).finish();
}

/** Decode a binary frame received from the server into a typed message. */
export function decode<T>(codec: ProtoDecoder<T>, data: unknown): T {
  return codec.decode(toBytes(data));
}

/** Normalize a Socket.IO binary payload (ArrayBuffer in the browser) to bytes. */
function toBytes(data: unknown): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    const view = data as ArrayBufferView;
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }
  throw new Error("Expected a binary protobuf frame from the server");
}
