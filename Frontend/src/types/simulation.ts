export interface FeedbackReport {
  strengths: string[];
  improvements: string[];
  consent_feedback: string;
  dignity_feedback: string;
  spoken_summary: string;
}

export interface AgentResponse {
  type: "agent_response";
  text: string;
  stage: "opening" | "conversation" | "trainer_redirect" | "feedback" | "completed";
  turn_count?: number;
  trainer_required: boolean;
  should_end: boolean;
  final_feedback: FeedbackReport | null;
}

export type VoiceStatus =
  | "idle"
  | "connecting"
  | "ready"
  | "listening"
  | "processing"
  | "speaking"
  | "feedback"
  | "completed"
  | "trainer_redirect"
  | "error";

export interface ConversationMessage {
  id: string;
  speaker: "student" | "margaret";
  text: string;
}
