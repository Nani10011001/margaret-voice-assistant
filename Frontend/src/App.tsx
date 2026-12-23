import {
  RotateCcw,
  WifiOff,
} from "lucide-react";

import { ConversationPanel } from "./components/ConversationPanel";
import { FeedbackPanel } from "./components/FeedbackPanel";
import { MargaretCard } from "./components/MargaretCard";
import { TrainerRedirect } from "./components/TrainerRedirect";
import { VoiceControls } from "./components/VoiceControls";
import { useMargaretSocket } from "./hooks/useMargaretSocket";

function App() {
  const {
    status,
    connected,
    messages,
    transcriptPreview,
    feedback,
    turnCount,
    error,
    startRecording,
    stopRecording,
    restart,
  } = useMargaretSocket();

  const isTrainerRedirect =
    status === "trainer_redirect";

  const isFeedbackStage =
    status === "feedback" ||
    status === "completed";

  const redirectMessage =
    messages.findLast(
      (message) => message.speaker === "margaret",
    )?.text ??
    "Please pause and speak with your trainer or supervisor.";

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-[#f5f1e8] text-[#1d3d35]">
      <header className="border-b border-[#dedfd6] bg-[#fbfaf6]/95">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4 lg:px-8">
          <div>
            <div className="flex items-baseline gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-[#183e36]">
                Margaret
              </h1>

              <span className="hidden rounded-full border border-[#d5ddd6] bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#718078] sm:inline">
                Fictional training simulation
              </span>
            </div>

            <p className="mt-0.5 text-sm text-[#718078]">
              Communication and dignity practice
            </p>
          </div>

          <button
            type="button"
            aria-label="Restart simulation"
            onClick={restart}
            className="flex h-10 items-center gap-2 rounded-xl border border-[#cbd5ce] bg-white px-3 text-sm font-semibold text-[#315b50] shadow-sm transition hover:bg-[#f5f8f5] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#a8cbb9]"
          >
            <RotateCcw
              size={16}
              aria-hidden="true"
            />

            <span className="hidden sm:inline">
              Restart
            </span>
          </button>
        </div>
      </header>

      <main className="mx-auto grid h-full min-h-0 w-full max-w-[1180px] gap-5 overflow-hidden px-4 py-5 md:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
        <aside className="space-y-4 overflow-y-auto">
          <MargaretCard
            status={status}
            connected={connected}
          />

          <section className="rounded-2xl border border-[#dde3dc] bg-[#fafbf8] px-4 py-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#718078]">
                Current turn
              </span>

              <strong className="text-[#214f46]">
                {turnCount} / 8
              </strong>
            </div>
          </section>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col gap-4 overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {isTrainerRedirect ? (
              <TrainerRedirect
                text={redirectMessage}
                onRestart={restart}
              />
            ) : isFeedbackStage && feedback ? (
              <FeedbackPanel
                feedback={feedback}
                onRestart={restart}
              />
            ) : (
              <ConversationPanel
                messages={messages}
                status={status}
                transcriptPreview={transcriptPreview}
              />
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex shrink-0 flex-col gap-3 rounded-2xl border border-[#ddbfb1] bg-[#fff8f3] px-4 py-3 text-[#795443] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <WifiOff
                  size={20}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />

                <div>
                  <p className="text-sm font-semibold">
                    Unable to connect to the simulation
                  </p>

                  <p className="mt-0.5 text-sm">
                    {error}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={restart}
                className="shrink-0 rounded-xl border border-[#cda997] bg-white px-4 py-2 text-sm font-semibold transition hover:bg-[#fff3ec] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#e8c8b8]"
              >
                Reconnect
              </button>
            </div>
          )}

          {!isTrainerRedirect && !isFeedbackStage && (
            <div className="shrink-0">
              <VoiceControls
                status={status}
                connected={connected}
                onStart={() => void startRecording()}
                onStop={stopRecording}
                onRestart={restart}
              />
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;