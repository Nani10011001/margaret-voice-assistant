import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  text: string;
  onRestart: () => void;
}

export function TrainerRedirect({ text, onRestart }: Props) {
  return (
    <section role="alert" className="rounded-[28px] border border-[#dfbda9] bg-[#fff8f1] p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 shrink-0 text-[#a45c3f]" size={22} />
        <div>
          <h2 className="text-lg font-semibold text-[#6b3e30]">Trainer support needed</h2>
          <p className="mt-2 text-sm leading-6 text-[#76584b]">{text}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRestart}
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#d3ad9b] bg-white px-4 py-2.5 text-sm font-semibold text-[#704735] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#dfbda9]"
      >
        <RotateCcw size={16} />
        Start new simulation
      </button>
    </section>
  );
}
