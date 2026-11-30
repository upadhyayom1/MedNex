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

  const activeConv = conversations.find((c) => c.id === activeId) || conversations[0];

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
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 h-[calc(100vh-11rem)] min-h-[540px]">
      {/* Conversation History */}
      <aside className="med-card rounded-2xl p-4 flex flex-col justify-between">
        <div className="space-y-3 overflow-y-auto">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0E7C7B] py-2.5 text-xs font-semibold text-white hover:bg-[#0A6261]"
          >
            <MessageSquarePlus className="h-4 w-4" /> New Conversation
          </button>

          <div className="space-y-1 pt-2">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#6A7F79]">
              Saved Topics
            </p>
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                  c.id === activeConv?.id
                    ? 'bg-[#E8F3F2] text-[#0E7C7B] font-semibold'
                    : 'text-[#415953] hover:bg-[#FAF9F6] hover:text-[#16302B]'
                }`}
              >
                <p className="truncate">{c.title}</p>
                <p className="mt-0.5 text-[10px] text-[#6A7F79]">
                  {c.messages.length} messages
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#F0D6A3] bg-[#FDF4E3] p-3 text-[11px] text-[#6B450B]">
          <div className="flex items-center gap-1.5 font-semibold mb-1 text-[#9A6314]">
            <ShieldAlert className="h-3.5 w-3.5" /> Safe Guidance Notice
          </div>
          This assistant explains your schedule and summaries only; it never prescribes or diagnoses.
        </div>
      </aside>

      {/* Main Q&A Thread */}
      <section className="lg:col-span-3 med-card rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5E0D5] px-5 py-3.5 bg-[#FAF9F6]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F3F2] border border-[#B7D9D7] text-[#0E7C7B]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif-editorial text-lg font-semibold text-[#16302B]">
                Ranger Health Assistant
              </h2>
              <p className="text-[11px] text-[#415953]">
                Plain-language medication & routine support
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#BEE3CC] bg-[#E9F5EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1F6E4A]">
            <Sparkles className="h-3 w-3" /> Informational Only
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FAF9F6]/50">
          {activeConv?.messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#0E7C7B] text-white'
                    : 'bg-white border border-[#E5E0D5] text-[#16302B]'
                }`}
              >
                <p>{m.content}</p>
                <div
                  className={`mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] ${
                    m.role === 'user' ? 'text-white/80' : 'text-[#6A7F79]'
                  }`}
                >
                  <span>{formatTimeOnly(m.timestamp)}</span>
                  {m.safetyNotice && <span>{m.safetyNotice}</span>}
                </div>
              </div>
            </div>
          ))}

          {typing && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-[#E5E0D5] bg-white px-4 py-3 text-xs font-medium text-[#0E7C7B]">
                Preparing response...
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-[#E5E0D5] p-4 space-y-3 bg-white">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_AI_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleSend(p)}
                className="rounded-full border border-[#E5E0D5] bg-[#FAF9F6] px-3 py-1 text-[11px] font-medium text-[#415953] hover:border-[#0E7C7B] hover:text-[#0E7C7B]"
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
              placeholder="Ask about your capsule schedule, missed doses, or weekly summary..."
              className="flex-1 rounded-full border border-[#CBD4CE] bg-[#FAF9F6] px-4 py-2.5 text-sm text-[#16302B] placeholder-[#6A7F79] focus:border-[#0E7C7B] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C7B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0A6261] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
          <p className="text-[10px] text-[#6A7F79]">{MEDICAL_DISCLAIMER}</p>
        </div>
      </section>
    </div>
  );
};
