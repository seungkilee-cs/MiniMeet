import React, { useEffect, useRef, useState } from "react";
import { useWebRTCMesh, MESH_MAX_PARTICIPANTS } from "../hooks/useWebRTCMesh";
import "../style/VideoChat.css";

interface Participant {
  id: string;
  username: string;
  email: string;
}

// Human-readable label for a peer's connection state (null when connected).
function connectionLabel(state?: RTCPeerConnectionState): string | null {
  switch (state) {
    case "new":
    case "connecting":
      return "Connecting…";
    case "disconnected":
      return "Reconnecting…";
    case "failed":
      return "Connection failed";
    default:
      return null;
  }
}

interface VideoChatMeshProps {
  roomId: string;
  currentUserId: string;
  participants?: Participant[];
  onLog: (message: string) => void;
  onError: (error: string) => void;
  initialVideo?: boolean;
  initialAudio?: boolean;
}

// Sentinel id for the local tile when pinning.
const LOCAL_TILE = "__local__";

const VideoChatMesh: React.FC<VideoChatMeshProps> = ({
  roomId,
  currentUserId,
  participants = [],
  onLog,
  onError,
  initialVideo = true,
  initialAudio = true,
}) => {
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);

  const {
    localVideoRef,
    connectedUserIds,
    startMeshCall,
    endMeshCall,
    toggleVideo,
    toggleAudio,
    isCallActive,
    isLocalVideoEnabled,
    isLocalAudioEnabled,
    localStream,
    remoteStreams,
    peerStates,
  } = useWebRTCMesh({
    roomId,
    localUserId: currentUserId,
    onLog,
    onError,
    initialVideo,
    initialAudio,
  });

  const others = participants.filter((p: Participant) => p.id !== currentUserId);
  const totalParticipants = connectedUserIds.length + (isCallActive ? 1 : 0);

  const togglePin = (id: string) =>
    setPinnedId((prev) => (prev === id ? null : id));

  // Active-speaker detection via Web Audio loudness sampling. Purely visual
  // and fully guarded — any failure leaves the call untouched.
  useEffect(() => {
    let raf = 0;
    let ctx: AudioContext | null = null;
    const samples: Array<{ id: string; analyser: AnalyserNode; data: Uint8Array }> =
      [];
    try {
      const AC: typeof AudioContext =
        window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const attach = (id: string, stream: MediaStream | null | undefined) => {
        if (!stream || stream.getAudioTracks().length === 0 || !ctx) return;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        samples.push({
          id,
          analyser,
          data: new Uint8Array(analyser.frequencyBinCount),
        });
      };
      attach(LOCAL_TILE, localStream);
      remoteStreams.forEach((stream, id) => attach(id, stream));

      const tick = () => {
        let loudestId: string | null = null;
        let loudest = 0;
        for (const s of samples) {
          s.analyser.getByteFrequencyData(s.data);
          let sum = 0;
          for (let i = 0; i < s.data.length; i++) sum += s.data[i];
          const avg = sum / s.data.length;
          if (avg > loudest) {
            loudest = avg;
            loudestId = s.id;
          }
        }
        setActiveSpeaker(loudest > 15 ? loudestId : null);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      /* Web Audio unavailable — skip active-speaker highlighting. */
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [localStream, remoteStreams]);

  // Update remote video elements when streams change
  useEffect(() => {
    remoteStreams.forEach((stream: MediaStream, userId: string) => {
      const videoElement = remoteVideoRefs.current.get(userId);
      if (videoElement && stream) {
        videoElement.srcObject = stream;
      }
    });
  }, [remoteStreams]);

  return (
    <div className="video-chat">
      <h2>
        Video Chat - Mesh{isCallActive && `: Active call with ${totalParticipants} participant${totalParticipants !== 1 ? "s" : ""}`}
      </h2>

      {/* Controls Section */}
      <div className="video-controls-section">
        {isCallActive ? (
          <>
            <button
              onClick={toggleVideo}
              className={`toggle-button ${isLocalVideoEnabled ? 'active' : ''}`}
            >
              Video {isLocalVideoEnabled ? "On" : "Off"}
            </button>

            <button
              onClick={toggleAudio}
              className={`toggle-button ${isLocalAudioEnabled ? 'active' : ''}`}
            >
              Mic {isLocalAudioEnabled ? "On" : "Off"}
            </button>

            <button className="end-call-button" onClick={endMeshCall}>
              End Call
            </button>
          </>
        ) : others.length > 0 ? (
          <button onClick={startMeshCall} className="call-button">
            Start Call ({others.length + 1})
          </button>
        ) : (
          <div className="video-waiting-message">
            Waiting for participants to join...
          </div>
        )}
      </div>

      {others.length + 1 > MESH_MAX_PARTICIPANTS && (
        <div className="video-cap-notice">
          Mesh calls work best with up to {MESH_MAX_PARTICIPANTS} people; extra
          participants may not connect.
        </div>
      )}

      <div
        className={`video-grid video-grid-${totalParticipants} ${pinnedId ? "pinned-mode" : ""}`}
      >
        {/* Local video */}
        <div
          className={`video-tile local-video ${pinnedId === LOCAL_TILE ? "pinned" : ""} ${activeSpeaker === LOCAL_TILE ? "active-speaker" : ""}`}
          onClick={() => togglePin(LOCAL_TILE)}
          title="Click to pin/unpin"
        >
          <div className="video-label">You</div>
          <video ref={localVideoRef} autoPlay muted playsInline className="video-element" />
          {!isLocalVideoEnabled && (
            <div className="video-overlay">Video Off</div>
          )}
        </div>

        {/* Remote videos - one per connected participant */}
        {connectedUserIds.map((userId: string) => {
          const participant = participants.find((p) => p.id === userId);
          const statusLabel = connectionLabel(peerStates.get(userId));
          return (
            <div
              key={userId}
              className={`video-tile remote-video ${pinnedId === userId ? "pinned" : ""} ${activeSpeaker === userId ? "active-speaker" : ""}`}
              onClick={() => togglePin(userId)}
              title="Click to pin/unpin"
            >
              <div className="video-label">{participant?.username || "User"}</div>
              <video
                ref={(el) => {
                  if (el) {
                    remoteVideoRefs.current.set(userId, el);
                    const stream = remoteStreams.get(userId);
                    if (stream && el.srcObject !== stream) {
                      el.srcObject = stream;
                    }
                  }
                }}
                autoPlay
                playsInline
                className="video-element"
              />
              {statusLabel && <div className="video-status">{statusLabel}</div>}
            </div>
          );
        })}
      </div>
      
      {!isCallActive && others.length === 0 && (
        <div className="video-waiting-message">
          Waiting for other participants...
        </div>
      )}
    </div>
  );
};

export default VideoChatMesh;
