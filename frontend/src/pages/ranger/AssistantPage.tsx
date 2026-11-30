import React, { useState } from 'react';
import { Bot, MessageSquarePlus, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { MEDICAL_DISCLAIMER, SUGGESTED_AI_PROMPTS } from '@/constants';
import { formatTimeOnly } from '@/utils/date';

export const AssistantPage: React.FC = () => {
  const { conversations, sendAssistantMessage, createConversation } = useAppData();
  const [activeId, setActiveId] = useState(conversations[0]?.id || '');
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  const activeConv =
    conversations.find((c) => c.id === activeId) || conversations[0];

  const handleSend = async (text?: string) => {
    const prompt = (text ?? input).trim();
    if (!prompt || !activeConv) return;
    if (!text) setInput('');
    setTyping(true);
    try {
      await sendAssistantMessage(activeConv.id, prompt);
    } finally {
      setTyping(false);
    }
  };

  const handleNewChat = async () => {
    const id = await createConversation();
    setActiveId(id);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 h-[calc(100vh-9.5rem)] min-h-[540px]">
      {/* Chat History Sidebar */}
      <aside className="med-card rounded-2xl p-4 flex flex-col justify-between">
        <div className="space-y-3 overflow-y-auto">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] py-2.5 text-xs font-semibold text-[#080D18]"
          >
            <MessageSquarePlus className="h-4 w-4" /> New Conversation
          </button>

          <div className="space-y-1.5 pt-2">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              Channels
            </p>
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                  c.id === activeConv?.id
                    ? 'bg-[#00D4FF]/12 text-[#00D4FF] border border-[#00D4FF]/30'
                    : 'text-[#94A3B8] hover:bg-slate-800/60 hover:text-[#F8FAFC]'
                }`}
              >
                <p className="truncate font-medium">{c.title}</p>
                <p className="mt-0.5 text-[10px] text-[#64748B]">
                  {c.messages.length} messages
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/10 p-3 text-[11px] text-[#FDE68A]">
          <div className="flex items-center gap-1.5 font-semibold mb-1">
            <ShieldAlert className="h-3.5 w-3.5" /> Safe AI Boundary
          </div>
          AI never alters prescriptions, diagnoses, or dosage instructions.
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-3 med-card-accent rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 text-[#00D4FF]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Med-Core AI Communicator
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Context-aware capsule & wellness assistant
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#22C55E]/35 bg-[#22C55E]/10 px-2.5 py-0.5 text-[11px] text-[#4ADE80]">
            <Sparkles className="h-3 w-3" /> Safe Mode Active
          </span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeConv?.messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-[#00D4FF]/20 to-[#3478F6]/25 border border-[#00D4FF]/35 text-[#F8FAFC]'
                    : 'bg-[#0B1220] border border-slate-800 text-[#F8FAFC]'
                }`}
              >
                <p>{m.content}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
                  <span>{formatTimeOnly(m.timestamp)}</span>
                  {m.safetyNotice && (
                    <span className="text-[#94A3B8]">{m.safetyNotice}</span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {typing && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-800 bg-[#0B1220] px-4 py-3 text-xs text-[#00D4FF]">
                Med-Core AI is synthesizing telemetry...
              </div>
            </div>
          )}
        </div>

        {/* Suggested Prompts & Input */}
        <div className="border-t border-slate-800 p-4 space-y-3 bg-[#0B1220]/60">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_AI_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleSend(p)}
                className="rounded-lg border border-slate-700 bg-[#151F30] px-2.5 py-1 text-[11px] text-[#94A3B8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your capsule schedule, missed doses, or symptoms..."
              className="flex-1 rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00D4FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2.5 text-xs font-semibold text-[#080D18] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
          <p className="text-[10px] text-[#64748B]">{MEDICAL_DISCLAIMER}</p>
        </div>
      </section>
    </div>
  );
};
