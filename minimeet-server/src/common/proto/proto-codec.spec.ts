import { WsException } from '@nestjs/websockets';
import { encodeProto, decodeProto } from './proto-codec';
import { WebRTCOffer, IceCandidate } from '../../generated/signaling';
import { NewMessage } from '../../generated/chat';

describe('proto-codec', () => {
  it('round-trips a WebRTCOffer to bytes and back', () => {
    const msg = {
      sdp: 'v=0\r\no=- 1 1 IN IP4 0.0.0.0',
      fromUserId: 'user-1',
      toUserId: 'user-2',
      roomId: 'room-1',
    };
    const bytes = encodeProto(WebRTCOffer, msg);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(decodeProto(WebRTCOffer, bytes)).toEqual(msg);
  });

  it('preserves optional ICE candidate fields', () => {
    const msg = {
      candidate: 'candidate:1 1 udp 2 1.2.3.4 5 typ host',
      sdpMid: '0',
      sdpMLineIndex: 0,
      fromUserId: 'a',
      toUserId: 'b',
      roomId: 'r',
    };
    const decoded = decodeProto(IceCandidate, encodeProto(IceCandidate, msg));
    expect(decoded.candidate).toBe(msg.candidate);
    expect(decoded.sdpMid).toBe('0');
    expect(decoded.sdpMLineIndex).toBe(0);
  });

  it('round-trips a nested NewMessage', () => {
    const msg = {
      id: 'm1',
      content: 'hello',
      sender: { id: 'u1', username: 'alice', email: 'a@x.io' },
      roomId: 'r1',
      timestamp: '2020-01-01T00:00:00.000Z',
    };
    expect(decodeProto(NewMessage, encodeProto(NewMessage, msg))).toEqual(msg);
  });

  it('accepts a Node Buffer payload (as Socket.IO delivers it)', () => {
    const bytes = encodeProto(WebRTCOffer, {
      sdp: 's',
      fromUserId: 'a',
      toUserId: 'b',
      roomId: 'r',
    });
    const decoded = decodeProto(WebRTCOffer, Buffer.from(bytes));
    expect(decoded.sdp).toBe('s');
  });

  it('throws a WsException on a non-binary payload', () => {
    expect(() => decodeProto(WebRTCOffer, { not: 'bytes' })).toThrow(
      WsException,
    );
  });
});
