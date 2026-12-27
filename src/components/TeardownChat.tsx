import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { CopyIcon, IconButton } from "@/components/Primitives";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/format";
import {
  clearTeardownMessages,
  listTeardownMessages,
  sendTeardownMessage,
  type ChatMessage,
} from "@/lib/teardown-chat.functions";

const SUGGESTIONS = [
  "Why did their top video take off?",
  "Which of their openings could I copy?",
  "What do they avoid that I should avoid too?",
];

export function TeardownChat({
  channelId,
  channelName,
}: {
  channelId: string;
  channelName: string;
}) {
  const qc = useQueryClient();
  const listFn = useServerFn(listTeardownMessages);
  const sendFn = useServerFn(sendTeardownMessage);
  const clearFn = useServerFn(clearTeardownMessages);
  const queryKey = ["teardown-chat", channelId];
  const [input, setInput] = useState("");
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => listFn({ data: { channel_id: channelId } }),
    staleTime: 1000 * 30,
  });

  const send = useMutation({
    mutationFn: (message: string) => sendFn({ data: { channel_id: channelId, message } }),
    onMutate: async (message) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<ChatMessage[]>(queryKey) ?? [];
      const mine: ChatMessage = {
        id: `tmp-${Date.now()}`,
        role: "user",
        content: message,
        sources: null,
        created_at: new Date().toISOString(),
      };
      qc.setQueryData<ChatMessage[]>(queryKey, [...prev, mine]);
      return { prev };
    },
    onError: (e, message, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
      setInput(message);
      toast.error(errorText(e, "That did not send. Try again."));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey });
      boxRef.current?.focus({ preventScroll: true });
    },
  });
  const clear = useMutation({
    mutationFn: () => clearFn({ data: { channel_id: channelId } }),
    onSuccess: () => qc.setQueryData(queryKey, []),
    onError: (e) => toast.error(errorText(e, "Could not clear the conversation")),
  });

  // Scroll the conversation, never the page: this used to drag the whole teardown to the bottom.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, send.isPending]);

  const ask = (text: string) => {
    if (!text.trim() || send.isPending) return;
    setInput("");
    send.mutate(text.trim());
  };

  return (
    <section
      aria-label={`Ask about ${channelName}`}
      className="flex flex-col self-start rounded-md bg-muted p-4 xl:sticky xl:top-8 xl:max-h-[calc(100vh-4rem)]"
    >
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2>Ask about this channel</h2>
        {messages.length > 0 && (
          <IconButton
            label="Clear conversation"
            onClick={() => clear.mutate()}
            disabled={clear.isPending}
          >
            <Trash2 />
          </IconButton>
        )}
      </div>

      <div
        ref={logRef}
        aria-live="polite"
        className="mt-2 max-h-[60vh] min-h-0 flex-1 space-y-4 overflow-y-auto"
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading your conversation</p>
        ) : messages.length === 0 ? (
          <>
            <p className="text-sm text-muted-foreground">
              Answers use this teardown and, when needed, a web search.
            </p>
            <ul className="border-t">
              {SUGGESTIONS.map((s) => (
                <li key={s} className="border-b">
                  <button
                    type="button"
                    onClick={() => ask(s)}
                    className="w-full py-2.5 text-left hover:underline"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <p
                key={m.id}
                className="ml-6 whitespace-pre-wrap rounded-md bg-primary px-3 py-2 text-primary-foreground"
              >
                {m.content}
              </p>
            ) : (
              <div key={m.id}>
                <div className="md break-words">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                </div>
                <div className="mt-1 flex items-start justify-between gap-2">
                  <p className="pt-2 text-[13px] text-muted-foreground">
                    {!!m.sources?.length && "From "}
                    {m.sources?.map((s, i) => (
                      <span key={s.url}>
                        {i > 0 && ", "}
                        <a
                          href={s.url}
                          title={s.title}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link"
                        >
                          {s.domain}
                        </a>
                      </span>
                    ))}
                  </p>
                  <CopyIcon text={m.content} label="Copy answer" />
                </div>
              </div>
            ),
          )
        )}
        {send.isPending && <p className="text-sm text-muted-foreground">Working on it</p>}
      </div>

      <form
        className="relative mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <Textarea
          ref={boxRef}
          aria-label={`Your question about ${channelName}`}
          placeholder="Your question"
          value={input}
          maxLength={2000}
          rows={2}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask(input);
            }
          }}
          className="resize-none bg-background pr-12"
        />
        <IconButton
          type="submit"
          label="Send"
          variant="default"
          disabled={send.isPending || !input.trim()}
          className="absolute bottom-2 right-2 h-8 w-8"
        >
          <ArrowUp />
        </IconButton>
      </form>
    </section>
  );
}
