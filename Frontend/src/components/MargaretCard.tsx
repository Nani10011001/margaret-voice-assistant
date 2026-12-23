import {
  AlertTriangle,
  CheckCircle2,
  LoaderCircle,
  Mic,
  Volume2,
  WifiOff,
  type LucideIcon,
} from "lucide-react";

import type { VoiceStatus } from "../types/simulation";

interface Props {
  status: VoiceStatus;
  connected: boolean;
}

interface StatusConfig {
  label: string;
  icon: LucideIcon;
  animated?: boolean;
}

const statusConfig: Record<VoiceStatus, StatusConfig> = {
  idle: {
    label: "Ready",
    icon: Mic,
  },
  connecting: {
    label: "Connecting",
    icon: LoaderCircle,
    animated: true,
  },
  ready: {
    label: "Ready",
    icon: Mic,
  },
  listening: {
    label: "Listening",
    icon: Mic,
  },
  processing: {
    label: "Margaret is thinking",
    icon: LoaderCircle,
    animated: true,
  },
  speaking: {
    label: "Margaret is speaking",
    icon: Volume2,
  },
  feedback: {
    label: "Preparing feedback",
    icon: LoaderCircle,
    animated: true,
  },
  completed: {
    label: "Session completed",
    icon: CheckCircle2,
  },
  trainer_redirect: {
    label: "Simulation paused",
    icon: AlertTriangle,
  },
  error: {
    label: "Connection issue",
    icon: WifiOff,
  },
};

export function MargaretCard({
  status,
  connected,
}: Props) {
  const config = statusConfig[status];
  const Icon = config.icon;

  const showActiveRing =
    status === "listening" ||
    status === "speaking";

  return (
    <section
      aria-labelledby="margaret-name"
      className="rounded-[28px] border border-[#d9e1da] bg-[#f9faf6] p-5 shadow-[0_12px_35px_rgba(38,69,61,0.08)]"
    >
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          {showActiveRing && (
            <span
              aria-hidden="true"
              className="absolute inset-[-7px] rounded-full border-2 border-[#72a894] opacity-70 motion-safe:animate-pulse"
            />
          )}

          <img
            src="/margaret.png"
            alt="Margaret, a fictional 82-year-old resident"
            className="h-20 w-20 rounded-full border-4 border-white object-cover object-top shadow-md"
          />
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6d8178]">
            Resident
          </p>

          <h2
            id="margaret-name"
            className="mt-1 text-2xl font-semibold text-[#183e36]"
          >
            Margaret
          </h2>

          <p className="mt-0.5 text-sm text-[#5e7168]">
            82-year-old resident
          </p>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-[#edf3ed] px-4 py-3"
      >
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#264f45]">
          <Icon
            size={17}
            aria-hidden="true"
            className={
              config.animated
                ? "shrink-0 motion-safe:animate-spin"
                : "shrink-0"
            }
          />

          <span className="truncate">
            {config.label}
          </span>
        </div>

        <span className="flex shrink-0 items-center gap-2 text-xs text-[#66776f]">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              connected
                ? "bg-[#4d957d]"
                : "bg-[#b26d61]"
            }`}
          />

          {connected ? "Connected" : "Disconnected"}
        </span>
      </div>
    </section>
  );
}