import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Answer, FAQS, GREETING, answerQuestion } from "../faq";
import { askSupportQuestion, isMockApi } from "../api/client";
import { Icon } from "./icons";
import { useTranslation } from "react-i18next";

interface Msg { from: "user" | "bot"; text: string; links?: Answer["links"]; source?: string }

export default function ChatWidget() {
  const { t } = useTranslation("public");
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: GREETING }]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [msgs, open]);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setInput("");
    setMsgs((messages) => [...messages, { from: "user", text: question }]);
    if (isMockApi) {
      const answer = answerQuestion(question);
      setMsgs((messages) => [...messages, { from: "bot", text: answer.text, links: answer.links, source: answer.source }]);
      return;
    }
    setBusy(true);
    try {
      const answer = await askSupportQuestion(question);
      setMsgs((messages) => [...messages, { from: "bot", text: answer.text, links: answer.links, source: answer.source }]);
    } catch {
      setMsgs((messages) => [...messages, { from: "bot", text: "The help service is temporarily unavailable. Please try again or contact the city administration." }]);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input); };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn btn-primary fixed bottom-4 right-4 z-[1000] rounded-full shadow-lg">
        <Icon name="chat" className="h-5 w-5" />
        {t("Ask a question")}
      </button>
    );
  }

  return (
    <section aria-label={t("Help chat")} className="fixed bottom-4 right-4 z-[1000] flex h-[32rem] max-h-[85vh] w-[22rem] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-line bg-white shadow-xl">
      <header className="flex items-center justify-between rounded-t-2xl bg-civic px-4 py-3 text-white">
        <h2 className="font-semibold">{t("Help")}</h2>
        <button onClick={() => setOpen(false)} className="text-sm font-medium text-white underline">{t("Close")}</button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3" role="log" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`mb-3 flex ${m.from === "user" ? "justify-end" : ""}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.from === "user" ? "bg-civic text-white" : "bg-paper"}`}>
              <p>{m.from === "bot" ? t(m.text) : m.text}</p>
              {m.links?.map((l) => <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="link mt-2 block">{t(l.label)}</Link>)}
              {m.source && <p className="mt-2 text-xs text-muted">{t("Source: {{source}}", { source: m.source })}</p>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      <div className="flex gap-2 overflow-x-auto border-t border-line px-3 py-2">
        {FAQS.slice(0, 5).map((f) => (
          <button key={f.id} disabled={busy} onClick={() => void ask(f.question)} className="shrink-0 rounded-full border border-line px-3 py-1 text-xs hover:border-civic disabled:opacity-50">{t(f.question)}</button>
        ))}
      </div>

      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <label htmlFor="chat-input" className="sr-only">{t("Your question")}</label>
        <input id="chat-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("Type your question")} className="input min-w-0 flex-1 py-2 text-sm" disabled={busy} />
        <button className="btn btn-primary btn-sm" disabled={busy}>{t(busy ? "Thinking..." : "Send")}</button>
      </form>
    </section>
  );
}
