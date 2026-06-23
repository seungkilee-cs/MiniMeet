import { useState, useEffect, useRef, useCallback } from "react";
import { socketService } from "../services/socket";
import { encode, decode } from "../services/protoCodec";
import {
  WebRTCOffer,
  WebRTCAnswer,
  IceCandidate,
  HangUp,
  OfferReceived,
  AnswerReceived,
  IceCandidateReceived,
  CallEnded,
} from "../generated/signaling";
import {
  GetRoomParticipants,
  RoomParticipants,
  RoomParticipantsError,
} from "../generated/room";

// Mesh topology connects every peer to every other peer, so upstream
// bandwidth grows with participant count. Keep calls small.
export const MESH_MAX_PARTICIPANTS = 5;

// STUN handles most NATs; a TURN relay (configured via env) is required for
// symmetric NATs. Without TURN, those peers silently fail to connect.
function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnUrl = process.env.REACT_APP_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: process.env.REACT_APP_TURN_USERNAME,
      credential: process.env.REACT_APP_TURN_CREDENTIAL,
    });
  }
  return servers;
}

interface UseWebRTCMeshProps {
  roomId: string;
  localUserId: string;
  onLog: (message: string) => void;
  onError: (error: string) => void;
  initialVideo?: boolean;
  initialAudio?: boolean;
}

interface ParticipantInfo {
  id: string;
  username: string;
  email: string;
  socketId?: string;
}

interface WebRTCMeshState {
  localStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  isCallActive: boolean;
  isLocalVideoEnabled: boolean;
  isLocalAudioEnabled: boolean;
  connectedUserIds: string[];
  peerStates: Map<string, RTCPeerConnectionState>;
}

export const useWebRTCMesh = ({
  roomId,
  localUserId,
  onLog,
  onError,
  initialVideo = true,
  initialAudio = true,
}: UseWebRTCMeshProps) => {
  const [state, setState] = useState<WebRTCMeshState>({
    localStream: null,
    remoteStreams: new Map(),
    isCallActive: false,
    isLocalVideoEnabled: initialVideo,
    isLocalAudioEnabled: initialAudio,
    connectedUserIds: [],
    peerStates: new Map(),
  });

  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  // Which peers we created the offer for (only the offerer renegotiates).
  const isOffererRef = useRef<Map<string, boolean>>(new Map());
  // Guards against overlapping ICE-restart attempts per peer.
  const restartingRef = useRef<Set<string>>(new Set());
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const mountedRef = useRef<boolean>(false);

  const ensureLocalMedia = useCallback(async (): Promise<MediaStream> => {
    if (state.localStream) return state.localStream;
    try {
      onLog("Requesting camera and microphone...");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      // Honor the pre-join mic/cam choice.
      if (!initialVideo) {
        stream.getVideoTracks().forEach((t) => (t.enabled = false));
      }
      if (!initialAudio) {
        stream.getAudioTracks().forEach((t) => (t.enabled = false));
      }
      setState((prev) => ({ ...prev, localStream: stream }));
      onLog("Camera and microphone granted");
      return stream;
    } catch (e: any) {
      onError(`Failed to get user media: ${e?.message || e}`);
      throw e;
    }
  }, [state.localStream, onLog, onError, initialVideo, initialAudio]);

  const getRoomParticipants = useCallback((): Promise<ParticipantInfo[]> => {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Timeout getting room participants"));
      }, 5000);

      const handler = (raw: unknown) => {
        clearTimeout(timeout);
        socketService.socket?.off("room-participants", handler);
        socketService.socket?.off("room-participants-error", errorHandler);
        const data = decode(RoomParticipants, raw);
        resolve(data.participants);
      };

      const errorHandler = (raw: unknown) => {
        clearTimeout(timeout);
        socketService.socket?.off("room-participants", handler);
        socketService.socket?.off("room-participants-error", errorHandler);
        const data = decode(RoomParticipantsError, raw);
        reject(new Error(data.error));
      };

      if (!socketService.socket) {
        reject(new Error("Socket not connected"));
        return;
      }
      socketService.socket.on("room-participants", handler);
      socketService.socket.on("room-participants-error", errorHandler);
      socketService.socket.emit(
        "get-room-participants",
        encode(GetRoomParticipants, { roomId }),
      );
    });
  }, [roomId]);

  // Recover a failed connection by renegotiating with an ICE-restart offer.
  // Only the original offerer drives this; the answerer handles the new offer
  // through the normal webrtc-offer-received path.
  const maybeRestartIce = useCallback(
    async (userId: string) => {
      const pc = peerConnectionsRef.current.get(userId);
      if (!pc) return;
      if (!isOffererRef.current.get(userId)) return;
      if (restartingRef.current.has(userId)) return;

      restartingRef.current.add(userId);
      try {
        onLog(`Attempting ICE restart for ${userId}`);
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        socketService.socket?.emit(
          "webrtc-offer",
          encode(WebRTCOffer, {
            sdp: offer.sdp ?? "",
            fromUserId: localUserId,
            toUserId: userId,
            roomId,
          }),
        );
      } catch (e: any) {
        onError(`ICE restart failed for ${userId}: ${e?.message || e}`);
      } finally {
        restartingRef.current.delete(userId);
      }
    },
    [localUserId, roomId, onLog, onError],
  );

  const createPeerForUser = useCallback(
    (userId: string, stream: MediaStream): RTCPeerConnection => {
      if (peerConnectionsRef.current.has(userId)) {
        return peerConnectionsRef.current.get(userId)!;
      }

      const pc = new RTCPeerConnection({ iceServers: buildIceServers() });

      onLog(`Creating peer connection for ${userId}`);

      // Add local tracks
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      // Handle ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          try {
            socketService.socket?.emit(
              "webrtc-ice-candidate",
              encode(IceCandidate, {
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid ?? undefined,
                sdpMLineIndex: event.candidate.sdpMLineIndex ?? undefined,
                fromUserId: localUserId,
                toUserId: userId,
                roomId,
              }),
            );
            onLog(`Sent ICE candidate to ${userId}`);
          } catch (e: any) {
            onError(`Failed to send ICE candidate: ${e?.message || e}`);
          }
        }
      };

      // Handle remote stream
      pc.ontrack = (event) => {
        onLog(
          `Remote track received from ${userId} (kind: ${event.track.kind})`,
        );

        let remoteStream = remoteStreamsRef.current.get(userId);
        if (!remoteStream) {
          remoteStream = new MediaStream();
          remoteStreamsRef.current.set(userId, remoteStream);
          onLog(`Created new remote stream for ${userId}`);
        }

        remoteStream.addTrack(event.track);
        onLog(`Added ${event.track.kind} track to stream for ${userId}`);

        setState((prev) => ({
          ...prev,
          remoteStreams: new Map(remoteStreamsRef.current),
          connectedUserIds: Array.from(remoteStreamsRef.current.keys()),
        }));
      };

      // Track and surface connection state; recover on failure.
      pc.onconnectionstatechange = () => {
        const cs = pc.connectionState;
        onLog(`PC state for ${userId}: ${cs}`);
        setState((prev) => {
          const peerStates = new Map(prev.peerStates);
          peerStates.set(userId, cs);
          return { ...prev, peerStates };
        });
        if (cs === "failed") {
          void maybeRestartIce(userId);
        }
      };

      peerConnectionsRef.current.set(userId, pc);
      return pc;
    },
    [localUserId, roomId, onLog, onError, maybeRestartIce],
  );

  const startMeshCall = useCallback(async () => {
    try {
      onLog("Starting mesh call...");

      const stream = await ensureLocalMedia();

      let participants = await getRoomParticipants();
      onLog(`Found ${participants.length} other participants`);

      if (participants.length === 0) {
        onError("No other participants in the room");
        return;
      }

      // Enforce the mesh capacity ceiling.
      if (participants.length + 1 > MESH_MAX_PARTICIPANTS) {
        onError(
          `Mesh calls support up to ${MESH_MAX_PARTICIPANTS} people; connecting to the first ${MESH_MAX_PARTICIPANTS - 1}.`,
        );
        participants = participants.slice(0, MESH_MAX_PARTICIPANTS - 1);
      }

      for (const participant of participants) {
        onLog(`Connecting to ${participant.username}`);
        const pc = createPeerForUser(participant.id, stream);
        isOffererRef.current.set(participant.id, true);

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);

        socketService.socket?.emit(
          "webrtc-offer",
          encode(WebRTCOffer, {
            sdp: offer.sdp ?? "",
            fromUserId: localUserId,
            toUserId: participant.id,
            roomId,
          }),
        );

        onLog(`Offer sent to ${participant.username}`);
      }

      setState((prev) => ({ ...prev, isCallActive: true }));
    } catch (e: any) {
      onError(`Failed to start mesh call: ${e?.message || e}`);
    }
  }, [
    ensureLocalMedia,
    getRoomParticipants,
    createPeerForUser,
    localUserId,
    roomId,
    onLog,
    onError,
  ]);

  const endMeshCall = useCallback(() => {
    onLog("Ending mesh call");

    try {
      peerConnectionsRef.current.forEach((pc, userId) => {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();

        try {
          socketService.socket?.emit(
            "webrtc-hang-up",
            encode(HangUp, { toUserId: userId, roomId }),
          );
        } catch {}
      });

      peerConnectionsRef.current.clear();
      remoteStreamsRef.current.clear();
      isOffererRef.current.clear();
      restartingRef.current.clear();

      if (state.localStream) {
        state.localStream.getTracks().forEach((t) => t.stop());
      }
    } finally {
      if (localVideoRef.current) localVideoRef.current.srcObject = null;

      setState({
        localStream: null,
        remoteStreams: new Map(),
        isCallActive: false,
        isLocalVideoEnabled: true,
        isLocalAudioEnabled: true,
        connectedUserIds: [],
        peerStates: new Map(),
      });
    }
  }, [roomId, state.localStream, onLog]);

  const toggleVideo = useCallback(() => {
    const track = state.localStream?.getVideoTracks()?.[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setState((prev) => ({ ...prev, isLocalVideoEnabled: track.enabled }));
    onLog(track.enabled ? "Video enabled" : "Video disabled");
  }, [state.localStream, onLog]);

  const toggleAudio = useCallback(() => {
    const track = state.localStream?.getAudioTracks()?.[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setState((prev) => ({ ...prev, isLocalAudioEnabled: track.enabled }));
    onLog(track.enabled ? "Audio unmuted" : "Audio muted");
  }, [state.localStream, onLog]);

  // Set up WebRTC event listeners
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!socketService.socket) return;
    const s = socketService.socket;

    const onOffer = async (raw: unknown) => {
      const data = decode(OfferReceived, raw);
      if (data.toUserId !== localUserId) return;

      try {
        onLog(`Offer received from ${data.fromUserId}`);
        const stream = await ensureLocalMedia();
        const pc = createPeerForUser(data.fromUserId, stream);
        // We answer this peer; the remote side renegotiates if needed.
        if (!isOffererRef.current.has(data.fromUserId)) {
          isOffererRef.current.set(data.fromUserId, false);
        }

        await pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socketService.socket?.emit(
          "webrtc-answer",
          encode(WebRTCAnswer, {
            sdp: answer.sdp ?? "",
            fromUserId: localUserId,
            toUserId: data.fromUserId,
            roomId,
          }),
        );

        setState((prev) => ({ ...prev, isCallActive: true }));
        onLog(`Answer sent to ${data.fromUserId}`);
      } catch (e: any) {
        onError(`Failed to handle offer: ${e?.message || e}`);
      }
    };

    const onAnswer = async (raw: unknown) => {
      const data = decode(AnswerReceived, raw);
      if (data.toUserId !== localUserId) return;

      const pc = peerConnectionsRef.current.get(data.fromUserId);
      if (!pc) return;

      try {
        onLog(`Answer received from ${data.fromUserId}`);
        await pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
        onLog(`Remote description set for ${data.fromUserId}`);
      } catch (e: any) {
        onError(`Failed to handle answer: ${e?.message || e}`);
      }
    };

    const onIce = async (raw: unknown) => {
      const data = decode(IceCandidateReceived, raw);
      if (data.toUserId !== localUserId) return;

      const pc = peerConnectionsRef.current.get(data.fromUserId);
      if (!pc) return;

      try {
        await pc.addIceCandidate({
          candidate: data.candidate,
          sdpMid: data.sdpMid ?? undefined,
          sdpMLineIndex: data.sdpMLineIndex ?? undefined,
        });
        onLog(`ICE candidate added from ${data.fromUserId}`);
      } catch (e: any) {
        onError(`Failed to add ICE candidate: ${e?.message || e}`);
      }
    };

    const onHangup = (raw: unknown) => {
      const data = decode(CallEnded, raw);
      if (data.toUserId !== localUserId) return;

      onLog(`${data.fromUserId} ended the call`);

      const pc = peerConnectionsRef.current.get(data.fromUserId);
      if (pc) {
        pc.close();
        peerConnectionsRef.current.delete(data.fromUserId);
      }
      remoteStreamsRef.current.delete(data.fromUserId);
      isOffererRef.current.delete(data.fromUserId);
      restartingRef.current.delete(data.fromUserId);

      setState((prev) => {
        const peerStates = new Map(prev.peerStates);
        peerStates.delete(data.fromUserId);
        return {
          ...prev,
          remoteStreams: new Map(remoteStreamsRef.current),
          connectedUserIds: Array.from(remoteStreamsRef.current.keys()),
          peerStates,
          isCallActive:
            remoteStreamsRef.current.size > 0 || prev.localStream !== null,
        };
      });
    };

    s.on("webrtc-offer-received", onOffer);
    s.on("webrtc-answer-received", onAnswer);
    s.on("webrtc-ice-candidate-received", onIce);
    s.on("webrtc-call-ended", onHangup);

    return () => {
      s.off("webrtc-offer-received", onOffer);
      s.off("webrtc-answer-received", onAnswer);
      s.off("webrtc-ice-candidate-received", onIce);
      s.off("webrtc-call-ended", onHangup);
    };
  }, [localUserId, roomId, ensureLocalMedia, createPeerForUser, onLog, onError]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mountedRef.current) return;
      endMeshCall();
    };
  }, [endMeshCall]);

  return {
    ...state,
    localVideoRef,
    remoteStreamsRef,
    startMeshCall,
    endMeshCall,
    toggleVideo,
    toggleAudio,
  };
};
