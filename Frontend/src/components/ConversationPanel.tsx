import { useEffect, useRef } from "react";
import type { ConversationMessage, VoiceStatus } from "../types/simulation";

interface Props {
  messages: ConversationMessage[];
  status: VoiceStatus;
  transcriptPreview: string;
}

export function ConversationPanel({ messages, status, transcriptPreview }: Props) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, status]);

  return (
    <section className="flex min-h-[390px] flex-col rounded-[28px] border border-[#dbe3dc] bg-white shadow-[0_14px_40px_rgba(38,69,61,0.07)]">
      <header className="border-b border-[#edf0ec] px-5 py-4">
        <h2 className="text-lg font-semibold text-[#183e36]">Conversation</h2>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-sm text-[#718078]">The conversation will appear here.</p>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.speaker === "student" ? "justify-end" : "justify-start"}`}
          >
            <div className="max-w-[82%]">
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#7a8981]">
                {message.speaker === "student" ? "You" : "Margaret"}
              </p>
              <div
                className={
                  message.speaker === "student"
                    ? "rounded-2xl rounded-br-md bg-[#214f46] px-4 py-3 text-sm leading-6 text-white"
                    : "rounded-2xl rounded-bl-md bg-[#edf3ed] px-4 py-3 text-sm leading-6 text-[#29473f]"
                }
              >
                {message.text}
              </div>
            </div>
          </div>
        ))}
        {transcriptPreview && (
          <div className="flex justify-end" aria-live="polite">
            <div className="max-w-[82%]">
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#7a8981]">You · live transcript</p>
              <div className="rounded-2xl rounded-br-md border border-dashed border-[#9eafa5] bg-[#f7f9f6] px-4 py-3 text-sm leading-6 text-[#52685e]">
                {transcriptPreview}
              </div>
            </div>
          </div>
        )}
        {status === "processing" && (
          <div className="flex justify-start">
            <p className="rounded-full bg-[#edf3ed] px-4 py-2 text-sm text-[#66776f]" role="status">
              Margaret is thinking…
            </p>
          </div>
        )}
        <div ref={endRef} />
      </div>
    </section>
  );
}
