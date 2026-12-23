import { HeartHandshake, ShieldCheck } from "lucide-react";
import type { FeedbackReport } from "../types/simulation";

interface Props {
  feedback: FeedbackReport;
  onRestart: () => void;
}

export function FeedbackPanel({ feedback, onRestart }: Props) {
  return (
    <section className="rounded-[28px] border border-[#dbe3dc] bg-[#f9faf6] p-5">
      <h2 className="text-xl font-semibold text-[#183e36]">Final feedback</h2>
      <p className="mt-2 text-sm leading-6 text-[#556b62]">{feedback.spoken_summary}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-4">
          <h3 className="text-sm font-semibold text-[#214f46]">Strengths</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#556b62]">
            {feedback.strengths.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-4">
          <h3 className="text-sm font-semibold text-[#214f46]">Areas to improve</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#556b62]">
            {feedback.improvements.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="flex gap-2 rounded-2xl bg-[#edf4ef] p-3 text-sm text-[#496158]">
          <ShieldCheck size={18} className="shrink-0 text-[#3d7967]" />
          <span><strong>Consent:</strong> {feedback.consent_feedback}</span>
        </p>
        <p className="flex gap-2 rounded-2xl bg-[#edf4ef] p-3 text-sm text-[#496158]">
          <HeartHandshake size={18} className="shrink-0 text-[#3d7967]" />
          <span><strong>Dignity:</strong> {feedback.dignity_feedback}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onRestart}
        className="mt-4 rounded-xl bg-[#214f46] px-4 py-2.5 text-sm font-semibold text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9bc1b1]"
      >
        Restart simulation
      </button>
    </section>
  );
}
