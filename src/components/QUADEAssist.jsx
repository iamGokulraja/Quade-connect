import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, ChevronDown, MessageCircle, Send, Sparkles, X } from "lucide-react";

import { NAV } from "../config/nav";
import { ROLE_LABEL, profilePath } from "../lib/constants";

const TOPICS = [
  {
    match: /leave|vacation|time off|holiday/i,
    title: "Leave",
    answer: "Open Leave to submit a request and review its approval status. The actions available there depend on your role and approval access.",
    link: /leave/i,
  },
  {
    match: /attendance|check.?in|check.?out|clock.?in/i,
    title: "Attendance",
    answer: "Open My Attendance to record or review your attendance. If location is requested, allow location access so the check-in can be verified.",
    link: /attendance/i,
  },
  {
    match: /worklog|work log|daily plan|daily work/i,
    title: "Worklog",
    answer: "Open Daily Worklog to prepare your day’s work entries. Available submission and review actions depend on your role.",
    link: /worklog/i,
  },
  {
    match: /project|task|my work|board/i,
    title: "Projects and tasks",
    answer: "Open your projects or work area to view the projects and tasks available to your account. Select a project to open its workspace.",
    link: /projects|my work|tasks/i,
  },
  {
    match: /quality|\bqc\b|drawing|review|rework|pdf/i,
    title: "Quality reviews",
    answer: "Open the QC reviews or project drawings area available in your menu to review drawings and their current workflow status.",
    link: /qc reviews|reviews|drawings|qc projects/i,
  },
  {
    match: /document|file|upload|download/i,
    title: "Documents and files",
    answer: "Open Documents or Files from your menu to browse the files available to your account. Project files may also be available inside a project workspace.",
    link: /documents|approved files|files/i,
  },
  {
    match: /chat|message|team connect|conversation/i,
    title: "Team Connect",
    answer: "Open Team Connect to view conversations and message people or groups available to your account.",
    link: /team connect/i,
  },
  {
    match: /kpi|performance|goal/i,
    title: "KPI and performance",
    answer: "Open My KPI or KPI Monitoring to view the performance information available for your role.",
    link: /my kpi|kpi monitoring/i,
  },
  {
    match: /people|employee|team|reporting|hierarchy/i,
    title: "People and teams",
    answer: "Open People, Teams, My Team, or Reporting Hierarchy from your menu to find the people information available to your role.",
    link: /people|teams|my team|hierarchy/i,
  },
  {
    match: /profile|password|account/i,
    title: "Your profile",
    answer: "Open your profile from the bottom of the navigation menu to review your account details and profile settings.",
    toProfile: true,
  },
  {
    match: /help|what can you|how do i|what do you do|start/i,
    title: "QUADE Connect help",
    answer: "I can help you find Projects, Worklogs, Attendance, Leave, Documents, Team Connect, KPI, QC, and people tools. Ask about a module and I’ll open the matching page available in your role menu.",
  },
];

const QUICK_PROMPTS = [
  { question: "Where can I see my projects?", match: /project|my work|task/i },
  { question: "How do I check attendance?", match: /attendance/i },
  { question: "How do I open Team Connect?", match: /team connect/i },
  { question: "How do I submit leave?", match: /leave/i },
  { question: "Where are my documents?", match: /documents|files/i },
];

function answerFor(question, links, profileTo) {
  const topic = TOPICS.find((item) => item.match.test(question));
  if (!topic) {
    return {
      text: "I can help you find a QUADE Connect page. Try asking about projects, worklogs, attendance, leave, documents, chat, KPI, QC, people, or your profile.",
      link: null,
    };
  }
  const link = topic.toProfile
    ? { label: "My profile", to: profileTo }
    : topic.link
      ? links.find(({ label }) => topic.link.test(label)) || null
      : null;
  return {
    text: topic.answer,
    link,
    fallback: !topic.toProfile && topic.link && !link ? "That page isn’t in your role’s navigation menu. Here are the sections currently available to you." : null,
  };
}

export default function QUADEAssist({ me }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const listRef = useRef(null);
  const links = useMemo(() => (NAV[me?.role] || []).flatMap((section) => section.items), [me?.role]);
  const suggestions = QUICK_PROMPTS.filter((prompt) => links.some(({ label }) => prompt.match.test(label))).slice(0, 3);

  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const send = (value = draft) => {
    const question = value.trim();
    if (!question) return;
    const response = answerFor(question, links, profilePath(me?.role));
    setMessages((current) => [
      ...current,
      { id: `${Date.now()}-user`, from: "user", text: question },
      { id: `${Date.now()}-assistant`, from: "assistant", ...response },
    ]);
    setDraft("");
  };

  return (
    <>
      {open && (
        <section aria-label="QUADE Assist chat" className="fixed bottom-20 right-3 z-[65] flex h-[min(42rem,calc(100dvh-6rem))] w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0D172A] shadow-2xl shadow-black/50 sm:bottom-24 sm:right-6">
          <header className="flex items-center gap-3 border-b border-slate-700 bg-[#111C32] px-4 py-3.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500/15 text-blue-300"><Bot size={21} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-white">QUADE Assist</h2>
              <p className="text-xs text-slate-400">App guide · {ROLE_LABEL[me?.role] || "User"}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close QUADE Assist" className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
          </header>

          <div ref={listRef} role="log" aria-live="polite" aria-relevant="additions" className="flex-1 space-y-4 overflow-y-auto p-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-300"><Sparkles size={15} /></span>
              <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-slate-700 bg-[#111C32] px-3.5 py-3 text-sm leading-relaxed text-slate-200">
                Hi{me?.full_name ? ` ${me.full_name.split(" ")[0]}` : ""}! I can help you find pages and understand where to start. What are you looking for?
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestions.map((item) => <button key={item.question} type="button" onClick={() => send(item.question)} className="rounded-full border border-slate-600 px-2.5 py-1.5 text-left text-xs text-slate-300 transition hover:border-blue-400/60 hover:text-white">{item.question}</button>)}
                </div>
              </div>
            </div>

            {messages.map((message) => (
              <div key={message.id} className={`flex items-start gap-2.5 ${message.from === "user" ? "justify-end" : ""}`}>
                {message.from === "assistant" && <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-300"><Bot size={15} /></span>}
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-3 text-sm leading-relaxed ${message.from === "user" ? "rounded-tr-sm bg-blue-600 text-white" : "rounded-tl-sm border border-slate-700 bg-[#111C32] text-slate-200"}`}>
                  <p>{message.text}</p>
                  {message.fallback && <p className="mt-2 text-xs text-amber-300">{message.fallback}</p>}
                  {message.link && <button type="button" onClick={() => { navigate(message.link.to); setOpen(false); }} className="mt-3 inline-flex items-center rounded-lg border border-blue-400/40 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-200 transition hover:bg-blue-500/20">Open {message.link.label}</button>}
                  {message.from === "assistant" && message.fallback && <div className="mt-2 flex flex-wrap gap-2">{suggestions.map((item) => <button key={item.to} type="button" onClick={() => { navigate(item.to); setOpen(false); }} className="rounded-lg border border-slate-600 px-2.5 py-1.5 text-xs text-slate-300 hover:border-blue-400/60 hover:text-white">{item.label}</button>)}</div>}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex items-center gap-2 border-t border-slate-700 bg-[#111C32] p-3">
            <label htmlFor="quade-assist-input" className="sr-only">Ask QUADE Assist</label>
            <input id="quade-assist-input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about a page or feature…" autoComplete="off" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#0D172A] px-3.5 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40" />
            <button type="submit" disabled={!draft.trim()} aria-label="Send message" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"><Send size={17} /></button>
          </form>
        </section>
      )}

      <button type="button" onClick={() => setOpen((current) => !current)} aria-label={open ? "Close QUADE Assist" : "Open QUADE Assist"} aria-expanded={open} className="fixed bottom-4 right-4 z-[66] inline-flex h-12 items-center gap-2 rounded-full border border-blue-300/25 bg-blue-600 px-4 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 transition hover:-translate-y-0.5 hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 sm:bottom-6 sm:right-6">
        {open ? <ChevronDown size={18} /> : <MessageCircle size={18} />}
        <span>QUADE Assist</span>
      </button>
    </>
  );
}
