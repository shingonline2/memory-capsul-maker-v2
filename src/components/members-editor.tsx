"use client";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MemberDraft = { name: string; relationship: string };

/**
 * Editor for trip members. Each row carries a name and an optional
 * relationship label (e.g. "Dad", "5-year-old son"). The relationship is
 * passed to AI enrichment as a hint so faces in photos can be matched to
 * the right person, and so chapter prose addresses people correctly.
 *
 * Empty trailing rows are dropped by the caller before submit; we don't
 * mutate state on blur to keep typing snappy.
 */
export function MembersEditor({
  values,
  onChange,
  disabled,
  max = 20,
  className,
}: {
  values: MemberDraft[];
  onChange: (next: MemberDraft[]) => void;
  disabled?: boolean;
  max?: number;
  className?: string;
}) {
  function update(i: number, patch: Partial<MemberDraft>) {
    const next = values.map((m, j) => (i === j ? { ...m, ...patch } : m));
    onChange(next);
  }
  function remove(i: number) {
    onChange(values.filter((_, j) => j !== i));
  }
  function add() {
    if (values.length >= max) return;
    onChange([...values, { name: "", relationship: "" }]);
  }

  return (
    <div className={cn("space-y-2", className)}>
      {values.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No companions yet. Add the people travelling with you.
        </p>
      )}
      <ul className="space-y-2">
        {values.map((m, i) => (
          <li
            key={i}
            className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-xl border border-border bg-card p-2"
          >
            <Input
              value={m.name}
              maxLength={40}
              placeholder="Name"
              disabled={disabled}
              onChange={(e) => update(i, { name: e.target.value })}
              className="h-9"
            />
            <Input
              value={m.relationship}
              maxLength={40}
              placeholder="Relationship (e.g. Dad)"
              disabled={disabled}
              onChange={(e) => update(i, { relationship: e.target.value })}
              className="h-9"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={() => remove(i)}
              aria-label="Remove companion"
              className="h-9 w-9 text-muted-foreground hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={add}
        disabled={disabled || values.length >= max}
        className="w-full"
      >
        <Plus className="mr-1.5 h-4 w-4" />
        Add companion
      </Button>
    </div>
  );
}
