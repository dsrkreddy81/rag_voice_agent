"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  useVoiceAssistant,
  BarVisualizer,
  VoiceAssistantControlBar,
  AgentState,
  useTrackTranscription,
  useLocalParticipant,
  useTracks,
} from "@livekit/components-react";
import { useCallback, useEffect, useState, useRef } from "react";
import { Track } from "livekit-client";
import "@livekit/components-styles";

interface TranscriptEntry {
  speaker: "user" | "agent";
  text: string;
  timestamp: Date;
  isFinal: boolean;
}

interface VoiceAgentProps {
  onDisconnect: () => void;
}

function PitchTimer({ startTime }: { startTime: Date }) {
  const [timeLeft, setTimeLeft] = useState(600);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime.getTime()) / 1000);
      const remaining = Math.max(0, 600 - elapsed);
      setTimeLeft(remaining);
    }, 1000);

    return () => clearInterval(interval);
  }, [startTime]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const isLow = timeLeft < 120;

  return (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${isLow ? 'bg-red-500/20' : 'bg-zinc-800'}`}>
      <svg className={`w-4 h-4 ${isLow ? 'text-red-500' : 'text-zinc-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <span className={`font-mono text-sm ${isLow ? 'text-red-500' : 'text-zinc-300'}`}>
        {minutes}:{seconds.toString().padStart(2, '0')}
      </span>
    </div>
  );
}

function TranscriptPanel({ transcripts }: { transcripts: TranscriptEntry[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcripts]);

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-900/50 rounded-lg"
    >
      {transcripts.length === 0 ? (
        <p className="text-zinc-500 text-center">
          Conversation transcript will appear here...
        </p>
      ) : (
        transcripts.map((entry, index) => (
          <div
            key={index}
            className={`flex ${
              entry.speaker === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-4 py-2 ${
                entry.speaker === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-orange-600/20 text-zinc-100 border border-orange-500/30"
              } ${!entry.isFinal ? "opacity-70" : ""}`}
            >
              <p className="text-xs font-semibold mb-1 opacity-70">
                {entry.speaker === "user" ? "You" : "PG"}
              </p>
              <p className="text-sm">{entry.text}</p>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function AgentContent({
  transcripts,
  setTranscripts,
  startTime,
}: {
  transcripts: TranscriptEntry[];
  setTranscripts: React.Dispatch<React.SetStateAction<TranscriptEntry[]>>;
  startTime: Date;
}) {
  const { state, audioTrack, agentTranscriptions } = useVoiceAssistant();
  const localParticipant = useLocalParticipant();

  const tracks = useTracks([Track.Source.Microphone]);
  const localAudioTrack = tracks.find(
    (t) => t.participant.isLocal && t.source === Track.Source.Microphone
  );

  const userTranscription = useTrackTranscription(localAudioTrack);

  useEffect(() => {
    if (agentTranscriptions && agentTranscriptions.length > 0) {
      const latest = agentTranscriptions[agentTranscriptions.length - 1];
      const latestIsFinal = latest.final;

      setTranscripts((prev) => {
        const lastAgentIndex = prev.findIndex(
          (t, i) => t.speaker === "agent" && !t.isFinal && i === prev.length - 1
        );

        if (lastAgentIndex >= 0 && !latestIsFinal) {
          const updated = [...prev];
          updated[lastAgentIndex] = {
            speaker: "agent",
            text: latest.text,
            timestamp: new Date(),
            isFinal: latestIsFinal,
          };
          return updated;
        } else if (latestIsFinal) {
          const filtered = prev.filter(
            (t, i) => !(t.speaker === "agent" && !t.isFinal && i === prev.length - 1)
          );
          return [
            ...filtered,
            {
              speaker: "agent",
              text: latest.text,
              timestamp: new Date(),
              isFinal: true,
            },
          ];
        } else {
          return [
            ...prev,
            {
              speaker: "agent",
              text: latest.text,
              timestamp: new Date(),
              isFinal: false,
            },
          ];
        }
      });
    }
  }, [agentTranscriptions, setTranscripts]);

  useEffect(() => {
    if (userTranscription.segments && userTranscription.segments.length > 0) {
      const latest = userTranscription.segments[userTranscription.segments.length - 1];

      setTranscripts((prev) => {
        const lastUserIndex = prev.findIndex(
          (t, i) => t.speaker === "user" && !t.isFinal && i === prev.length - 1
        );

        if (lastUserIndex >= 0 && !latest.final) {
          const updated = [...prev];
          updated[lastUserIndex] = {
            speaker: "user",
            text: latest.text,
            timestamp: new Date(),
            isFinal: latest.final,
          };
          return updated;
        } else if (latest.final) {
          const filtered = prev.filter(
            (t, i) => !(t.speaker === "user" && !t.isFinal && i === prev.length - 1)
          );
          return [
            ...filtered,
            {
              speaker: "user",
              text: latest.text,
              timestamp: new Date(),
              isFinal: true,
            },
          ];
        } else {
          return [
            ...prev,
            {
              speaker: "user",
              text: latest.text,
              timestamp: new Date(),
              isFinal: false,
            },
          ];
        }
      });
    }
  }, [userTranscription.segments, setTranscripts]);

  const getStatusText = (state: AgentState) => {
    switch (state) {
      case "listening":
        return "🎤 Listening...";
      case "thinking":
        return "🤔 PG is thinking...";
      case "speaking":
        return "🗣️ PG is speaking...";
      case "connecting":
        return "📡 Connecting...";
      case "initializing":
        return "⚙️ Initializing...";
      default:
        return "Ready";
    }
  };

  const getStatusColor = (state: AgentState) => {
    switch (state) {
      case "listening":
        return "bg-green-500";
      case "thinking":
        return "bg-yellow-500";
      case "speaking":
        return "bg-orange-500";
      case "connecting":
      case "initializing":
        return "bg-blue-500";
      default:
        return "bg-zinc-500";
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header with status and timer */}
      <div className="flex items-center justify-between p-4 border-b border-zinc-700">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${getStatusColor(state)} animate-pulse`} />
          <span className="text-zinc-300 text-sm">{getStatusText(state)}</span>
        </div>
        <PitchTimer startTime={startTime} />
      </div>

      {/* Transcript panel */}
      <div className="flex-1 p-4 overflow-hidden flex flex-col">
        <TranscriptPanel transcripts={transcripts} />
      </div>

      {/* Audio visualizer */}
      <div className="p-4 flex justify-center">
        <div className="h-16 w-64">
          <BarVisualizer
            state={state}
            barCount={5}
            trackRef={audioTrack}
            className="h-full"
          />
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 border-t border-zinc-700">
        <VoiceAssistantControlBar />
      </div>
    </div>
  );
}

export default function VoiceAgent({ onDisconnect }: VoiceAgentProps) {
  const [connectionDetails, setConnectionDetails] = useState<{
    token: string;
    wsUrl: string;
    roomName: string;
  } | null>(null);
  const [loadingState, setLoadingState] = useState<string>("Initializing...");
  const [isConnecting, setIsConnecting] = useState(true);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [startTime] = useState<Date>(new Date());

  const fetchConnectionDetails = useCallback(async () => {
    try {
      setLoadingState("Connecting to PG...");
      const response = await fetch("http://localhost:8000/token");

      setLoadingState("Getting room access...");
      const data = await response.json();

      setLoadingState("Preparing The Mom Test...");
      await new Promise(resolve => setTimeout(resolve, 500));

      setConnectionDetails({
        token: data.token,
        wsUrl: data.wsUrl,
        roomName: data.roomName,
      });

      setLoadingState("Ready to pitch!");
      await new Promise(resolve => setTimeout(resolve, 300));
      setIsConnecting(false);
    } catch (error) {
      console.error("Failed to get token:", error);
      setLoadingState("Connection failed. Please try again.");
      setIsConnecting(false);
    }
  }, []);

  useEffect(() => {
    fetchConnectionDetails();
  }, [fetchConnectionDetails]);

  if (isConnecting || !connectionDetails) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <div className="text-center">
            <p className="text-zinc-200 font-medium">{loadingState}</p>
            <div className="flex items-center justify-center gap-2 mt-2">
              <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LiveKitRoom
      token={connectionDetails.token}
      serverUrl={connectionDetails.wsUrl}
      connect={true}
      audio={true}
      video={false}
      onDisconnected={onDisconnect}
      className="h-full flex flex-col"
    >
      <AgentContent
        transcripts={transcripts}
        setTranscripts={setTranscripts}
        startTime={startTime}
      />
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
