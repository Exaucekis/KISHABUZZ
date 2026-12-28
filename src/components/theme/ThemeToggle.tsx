"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  className,
  labelled = false,
}: {
  className?: string;
  labelled?: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "dark" ? "Mode clair" : "Mode sombre";
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(labelled ? "chip gap-2" : "site-icon-btn", className)}
      aria-label={labelled ? undefined : next}
      title={labelled ? undefined : next}
    >
      <Icon className={labelled ? "h-4 w-4" : "h-5 w-5"} aria-hidden />
      {labelled ? next : null}
    </button>
  );
}
