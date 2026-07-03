"use client";
import { Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type Member = { id: string; display_name: string };

/**
 * Chip-multi-select for tagging trip members on a memory. Sorted by name.
 * Empty roster renders a hint, not a control.
 */
export function MemberTagger({
  members,
  selected,
  onChange,
  disabled,
  className,
}: {
  members: Member[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  className?: string;
}) {
  if (members.length === 0) {
    return (
      <p className={cn("text-xs text-muted-foreground", className)}>
        Add members to this trip first to tag them in your memories.
      </p>
    );
  }
  const set = new Set(selected);
  function toggle(id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(Array.from(next));
  }
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2">
        <Users className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Tag members
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {members.map((m) => {
          const active = set.has(m.id);
          return (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(m.id)}
              aria-pressed={active}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold",
                  active ? "bg-white/20 text-white" : "bg-gradient-primary text-white",
                )}
              >
                {(m.display_name[0] ?? "?").toUpperCase()}
              </span>
              {m.display_name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
