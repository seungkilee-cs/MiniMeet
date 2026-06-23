import React, { useEffect, useRef, useState } from "react";

interface PreJoinProps {
  name: string;
  room: string;
  isJoining: boolean;
  error?: string;
  onProceed: (initialVideo: boolean, initialAudio: boolean) => void;
  onCancel: () => void;
}

// "Green room": preview the camera and choose the initial mic/cam state
// before entering the call.
const PreJoin: React.FC<PreJoinProps> = ({
  name,
  room,
  isJoining,
  error,
  onProceed,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [videoOn, setVideoOn] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const [mediaError, setMediaError] = useState("");

  // Acquire a preview stream on mount; tear it down on unmount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch (e: any) {
        if (!cancelled) {
          setMediaError(
            "Could not access camera/microphone — you can still join.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Reflect the toggles on the preview tracks.
  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = videoOn));
  }, [videoOn]);
  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = audioOn));
  }, [audioOn]);

  const proceed = () => {
    // Release the preview stream; the call acquires its own.
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    onProceed(videoOn, audioOn);
  };

  return (
    <div className="lobby">
      <div className="prejoin-card">
        <div className="prejoin-preview">
          <video ref={videoRef} autoPlay muted playsInline />
          {!videoOn && <div className="prejoin-camoff">Camera off</div>}
        </div>

        <div className="prejoin-meta">
          <span className="prejoin-room">Joining #{room}</span>
          <span className="prejoin-name">as {name}</span>
        </div>

        {mediaError && <div className="lobby-error">{mediaError}</div>}
        {error && <div className="lobby-error">{error}</div>}

        <div className="prejoin-controls">
          <button
            className={`prejoin-toggle ${videoOn ? "on" : "off"}`}
            onClick={() => setVideoOn((v) => !v)}
            type="button"
          >
            {videoOn ? "Camera on" : "Camera off"}
          </button>
          <button
            className={`prejoin-toggle ${audioOn ? "on" : "off"}`}
            onClick={() => setAudioOn((a) => !a)}
            type="button"
          >
            {audioOn ? "Mic on" : "Mic off"}
          </button>
        </div>

        <div className="prejoin-actions">
          <button className="prejoin-back" onClick={onCancel} type="button">
            Back
          </button>
          <button
            className="lobby-join"
            onClick={proceed}
            disabled={isJoining}
            type="button"
          >
            {isJoining ? "Joining…" : "Join now"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PreJoin;
