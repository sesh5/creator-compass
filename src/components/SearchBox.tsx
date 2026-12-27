import { useNavigate, useRouterState } from "@tanstack/react-router";
import { History, Search, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/Primitives";
import { useDeleteHistory, useHistory } from "@/lib/use-history";
import { useWatchlist } from "@/lib/use-watchlist";
import { cn } from "@/lib/utils";

/** The one search on the site. It offers the person's own recent searches and saved channels. */
export function SearchBox({ className }: { className?: string }) {
  const navigate = useNavigate();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  const onPage = useRouterState({
    select: (s) =>
      s.location.pathname === "/search"
        ? String((s.location.search as { q?: string }).q ?? "")
        : "",
  });
  const [text, setText] = useState(onPage);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const { data: history } = useHistory();
  const { data: watchlist } = useWatchlist();
  const forget = useDeleteHistory();

  useEffect(() => setText(onPage), [onPage]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      // There are two boxes, one for phones and one for wide screens. Only one is on screen.
      if (!input.current?.offsetParent) return;
      e.preventDefault();
      input.current.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  const typed = text.trim().toLowerCase();
  const matches = (s: string) => typed === onPage.toLowerCase() || s.toLowerCase().includes(typed);
  const options = [
    ...(history ?? [])
      .filter((h) => h.kind === "lookup" && matches(h.query))
      .slice(0, 6)
      .map((h) => ({
        key: h.id,
        label: h.query,
        recent: true,
        image: null as string | null,
        go: () => search(h.query),
      })),
    ...(watchlist ?? [])
      .filter((w) => matches(w.channel_name))
      .slice(0, 5)
      .map((w) => ({
        key: w.id,
        label: w.channel_name,
        recent: false,
        image: w.thumbnail_url,
        go: () =>
          navigate({
            to: "/teardown/$channelId",
            params: { channelId: w.competitor_channel_id },
          }),
      })),
  ];

  function close() {
    setOpen(false);
    setAt(-1);
    input.current?.blur();
  }
  function search(q: string) {
    setText(q);
    navigate({ to: "/search", search: { q } });
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
    if (!options.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    setOpen(true);
    const n = options.length;
    setAt((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
  };

  const showing = open && options.length > 0;
  return (
    <form
      ref={box}
      role="search"
      className={cn("relative flex", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const picked = showing ? options[at] : undefined;
        if (picked) picked.go();
        else if (text.trim()) search(text.trim());
        else return;
        close();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Search for a channel"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && at >= 0 ? `${listId}-${at}` : undefined}
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Channel name, link or @handle"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-11 min-w-0 flex-1 rounded-l-md border border-r-0 border-input bg-background px-3.5 pr-10 text-base placeholder:text-muted-foreground focus-visible:outline-offset-0"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear the search box"
          onClick={() => {
            setText("");
            input.current?.focus();
          }}
          className="absolute right-14 top-0 grid h-11 w-10 place-items-center text-muted-foreground hover:text-foreground"
        >
          <X className="h-[18px] w-[18px]" />
        </button>
      )}
      <button
        type="submit"
        aria-label="Search"
        className="grid h-11 w-14 shrink-0 place-items-center rounded-r-md border border-input bg-secondary hover:bg-border"
      >
        <Search className="h-5 w-5" />
      </button>

      {showing && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Recent searches and saved channels"
          className="absolute inset-x-0 top-[calc(100%+4px)] z-50 overflow-hidden rounded-md border bg-popover py-1.5 shadow-lg"
        >
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setAt(i)}
              className={cn("flex items-center", i === at && "bg-secondary")}
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  o.go();
                  close();
                }}
                className="flex h-10 min-w-0 flex-1 items-center gap-3 px-3.5 text-left"
              >
                {o.recent ? (
                  <History className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
                ) : (
                  <Avatar src={o.image} name={o.label} className="-mx-[3px] h-6 w-6 text-xs" />
                )}
                <span className="truncate">{o.label}</span>
                {!o.recent && (
                  <span className="ml-auto shrink-0 text-sm text-muted-foreground">Saved</span>
                )}
              </button>
              {o.recent && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Remove ${o.label} from your history`}
                  onClick={() => forget.mutate(o.key)}
                  className="h-10 shrink-0 px-3.5 text-sm text-muted-foreground hover:text-foreground hover:underline"
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
