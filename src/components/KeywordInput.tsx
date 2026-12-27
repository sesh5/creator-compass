import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MAX = 8;

/** Adds on Enter, comma, the button, or when leaving the box, so a typed keyword is never lost. */
export function KeywordInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [text, setText] = useState("");
  const full = value.length >= MAX;

  const add = (raw: string) => {
    const next = [...value];
    for (const part of raw.split(",")) {
      const k = part.trim().toLowerCase().slice(0, 40);
      if (k && !next.includes(k) && next.length < MAX) next.push(k);
    }
    if (next.length !== value.length) onChange(next);
    setText("");
  };

  return (
    <div>
      <div className="flex gap-2">
        <Input
          id={id}
          placeholder={full ? "Eight is the most" : "budget travel, street food"}
          value={text}
          disabled={full}
          onChange={(e) =>
            e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value)
          }
          onBlur={() => text.trim() && add(text)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
        />
        <Button type="button" variant="outline" onClick={() => add(text)} disabled={!text.trim()}>
          <Plus /> Add
        </Button>
      </div>
      {value.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {value.map((k) => (
            <li key={k} className="flex items-center rounded bg-secondary pl-2.5 text-sm">
              {k}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== k))}
                aria-label={`Remove ${k}`}
                className="grid h-8 w-8 place-items-center text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
