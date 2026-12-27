import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatNumber, formatTimes, videoUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The mark is the app's own chart: one bar past the line, one short of it. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 22 22" aria-hidden="true" className={cn("h-[22px] w-[22px]", className)}>
      <rect x="0" y="3" width="22" height="6" fill="var(--hit)" />
      <rect x="0" y="13" width="9" height="6" fill="var(--bar)" />
      <rect x="12" y="0" width="2" height="22" fill="currentColor" />
    </svg>
  );
}

export function PageHeader({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1>{title}</h1>
        {children && <p className="mt-1.5 max-w-[62ch] text-muted-foreground">{children}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

/** Says what is missing and what to do about it. No picture, no box. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-t py-6">
      <p className="max-w-[58ch] text-muted-foreground">{children}</p>
      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

/** Every icon-only control goes through here, so each one has a name, a tooltip and a 36px target. */
export function IconButton({
  label,
  side,
  children,
  ...props
}: { label: string; side?: "right" | "top" | "bottom" } & ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

function useCopied() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("The browser blocked copying. Select the text and copy it by hand.");
    }
  };
  return { copied, copy };
}

export function CopyIcon({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopied();
  return (
    <IconButton label={copied ? "Copied" : label} onClick={() => copy(text)}>
      {copied ? <Check /> : <Copy />}
    </IconButton>
  );
}

export function CopyButton({
  text,
  children,
  ...props
}: { text: string | (() => string) } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const { copied, copy } = useCopied();
  return (
    <Button
      variant="outline"
      {...props}
      onClick={() => copy(typeof text === "string" ? text : text())}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : children}
    </Button>
  );
}

export function Avatar({
  src,
  name,
  className,
}: {
  src?: string | null;
  name: string;
  className?: string;
}) {
  const box = cn("h-9 w-9 shrink-0 rounded-full bg-secondary object-cover", className);
  return src ? (
    <img src={src} alt="" className={box} loading="lazy" referrerPolicy="no-referrer" />
  ) : (
    <span aria-hidden="true" className={cn(box, "grid place-items-center text-sm font-semibold")}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

export function Thumb({
  id,
  src,
  title,
  className,
}: {
  id: string;
  src: string;
  title: string;
  className?: string;
}) {
  return (
    <a
      href={videoUrl(id)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Watch ${title} on YouTube`}
      className={cn("block aspect-video overflow-hidden rounded-md bg-secondary", className)}
    >
      <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
    </a>
  );
}

/**
 * Views drawn against the channel's subscriber count. The upright line is the subscriber count, so a
 * bar that crosses it got more views than the channel has subscribers. Those bars are orange.
 */
export function SizeBar({
  score,
  max,
  className,
}: {
  score: number;
  max: number;
  className?: string;
}) {
  const scale = Math.max(max, 1) * 1.04;
  return (
    <div
      role="img"
      aria-label={`${formatTimes(score)} the channel's subscriber count`}
      className={cn("relative h-2 bg-secondary", className)}
    >
      <div
        className={cn("h-full", score >= 1 ? "bg-hit" : "bg-bar")}
        style={{ width: `${Math.max(0.6, (score / scale) * 100)}%` }}
      />
      <div
        className="absolute -bottom-1 -top-1 w-0.5 bg-foreground"
        style={{ left: `${(1 / scale) * 100}%` }}
      />
    </div>
  );
}

export function BarKey() {
  return (
    <p className="text-[13px] text-muted-foreground">
      The upright line is the channel's subscriber count. A bar that passes it turns{" "}
      <span aria-hidden="true" className="mx-0.5 inline-block h-2 w-3 bg-hit" /> orange, because the
      video got more views than the channel has subscribers.
    </p>
  );
}

export function Views({ views, score }: { views: number; score: number | null }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-[13px] text-muted-foreground">
      <span>{formatNumber(views)} views</span>
      <span className="font-semibold text-foreground">{formatTimes(score)}</span>
    </p>
  );
}
