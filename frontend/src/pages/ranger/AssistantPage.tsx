import { toast } from 'sonner';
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
    if (!prompt || typing) return;
    setTyping(true);
    try {
      const id = activeConv?.id ?? await createConversation();
      setActiveId(id);
      await sendAssistantMessage(id, prompt);
      if (!text) setInput('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to send the message');
    } finally {
      setTyping(false);
    }
  };

  const handleNewChat = async () => {
    try {
      setActiveId(await createConversation());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to start a chat');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 h-[calc(100vh-11rem)] min-h-[540px]">
      {/* Conversation History */}
      <aside className="med-card rounded-2xl p-4 flex flex-col justify-between">
        <div className="space-y-3 overflow-y-auto">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#07858A] py-2.5 text-xs font-semibold text-white hover:bg-[#05696D]"
          >
            <MessageSquarePlus className="h-4 w-4" /> New Conversation
          </button>

          <div className="space-y-1 pt-2">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#666666]">
              Saved Topics
            </p>
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                  c.id === activeConv?.id
                    ? 'bg-[#E4F1F3] text-[#07858A] font-semibold'
                    : 'text-[#666666] hover:bg-[#FFFFFF] hover:text-[#171717]'
                }`}
              >
                <p className="truncate">{c.title}</p>
                <p className="mt-0.5 text-[10px] text-[#666666]">
                  {c.messages.length} messages
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[11px] text-[#6B450B]">
          <div className="flex items-center gap-1.5 font-semibold mb-1 text-[#B45309]">
            <ShieldAlert className="h-3.5 w-3.5" /> Safe Guidance Notice
          </div>
          This assistant explains your schedule and summaries only; it never prescribes or diagnoses.
        </div>
      </aside>

      {/* Main Q&A Thread */}
      <section className="lg:col-span-3 med-card rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5E8E8] px-5 py-3.5 bg-[#FFFFFF]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1F3] border border-[#B6DCE0] text-[#07858A]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif-editorial text-lg font-semibold text-[#171717]">
                Ranger Health Assistant
              </h2>
              <p className="text-[11px] text-[#666666]">
                Plain-language medication & routine support
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
            <Sparkles className="h-3 w-3" /> Informational Only
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FFFFFF]/50">
          {activeConv?.messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#07858A] text-white'
                    : 'bg-white border border-[#E5E8E8] text-[#171717]'
                }`}
              >
                <p>{m.content}</p>
                <div
                  className={`mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] ${
                    m.role === 'user' ? 'text-white/80' : 'text-[#666666]'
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
              <div className="rounded-2xl border border-[#E5E8E8] bg-white px-4 py-3 text-xs font-medium text-[#07858A]">
                Preparing response...
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-[#E5E8E8] p-4 space-y-3 bg-white">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_AI_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleSend(p)}
                className="rounded-full border border-[#E5E8E8] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#666666] hover:border-[#07858A] hover:text-[#07858A]"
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
              className="flex-1 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#171717] placeholder-[#666666] focus:border-[#07858A] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#07858A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#05696D] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
          <p className="text-[10px] text-[#666666]">{MEDICAL_DISCLAIMER}</p>
        </div>
      </section>
    </div>
  );
};
