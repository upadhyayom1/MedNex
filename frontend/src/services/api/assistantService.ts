import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_CONVERSATIONS } from '@/store/demoStore';
import { ApiEnvelope, AssistantConversation, AssistantMessage } from '@/types';

interface BackendConversation {
  id: string;
  title: string | null;
  updatedAt: string;
}

interface BackendMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  safetyCategory: string | null;
  createdAt: string;
}

export const assistantService = {
  async listConversations(): Promise<AssistantConversation[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<BackendConversation[]>>('/assistant/conversations');
      const convs = res.data.data;
      const hydrated = await Promise.all(
        convs.map(async (c) => {
          const msgsRes = await apiClient.get<ApiEnvelope<BackendMessage[]>>(
            `/assistant/conversations/${c.id}/messages`
          );
          return {
            id: c.id,
            title: c.title || 'Med-Core Consultation',
            updatedAt: c.updatedAt,
            messages: msgsRes.data.data.map((m) => ({
              id: m.id,
              role: m.role === 'USER' ? ('user' as const) : ('assistant' as const),
              content: m.content,
              timestamp: m.createdAt,
              safetyNotice: m.safetyCategory || undefined,
            })),
          };
        })
      );
      return hydrated;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_CONVERSATIONS];
      throw err;
    }
  },

  async createConversation(title = 'New Health Consultation'): Promise<AssistantConversation> {
    try {
      const res = await apiClient.post<ApiEnvelope<BackendConversation>>('/assistant/conversations', {
        title,
        retentionDays: 30,
        consentSettings: {
          includeCapsules: true,
          includeAdherence: true,
          includeSymptoms: false,
        },
      });
      return {
        id: res.data.data.id,
        title: res.data.data.title || title,
        updatedAt: res.data.data.updatedAt,
        messages: [],
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
    return {
      id: `conv-${Date.now()}`,
      title,
      updatedAt: new Date().toISOString(),
      messages: [],
    };
  },

  async sendMessage(conversationId: string, prompt: string): Promise<AssistantMessage> {
    try {
      const res = await apiClient.post<
        ApiEnvelope<{ assistantMessage?: BackendMessage; userMessage?: BackendMessage } | BackendMessage>
      >(`/assistant/conversations/${conversationId}/messages`, { content: prompt });
      const data = res.data.data;
      const assistantMsg = 'assistantMessage' in data && data.assistantMessage ? data.assistantMessage : (data as BackendMessage);
      return {
        id: assistantMsg.id,
        role: 'assistant',
        content: assistantMsg.content,
        timestamp: assistantMsg.createdAt || new Date().toISOString(),
        safetyNotice: assistantMsg.safetyCategory || 'Informational guidance only.',
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

    const lower = prompt.toLowerCase();
    let reply =
      'I reviewed your active Ranger Med-Core telemetry. Your current 7-day capsule adherence is 91%, and your Wellness Score is 88/100. Ask me about your capsule schedule, missed-dose patterns, or recorded symptoms.';

    if (lower.includes('schedule') || lower.includes('capsule')) {
      reply =
        'Your active Power Capsules:\n• Morphin-D3 Complex (2000 IU) — 8:00 AM daily\n• CardioShield Omega (1000 mg) — 1:00 PM & 8:00 PM\n• Chrono-Mag 400 (400 mg) — 9:30 PM daily\n\nPlease follow your prescribing clinician’s instructions for any timing adjustments.';
    } else if (lower.includes('missing') || lower.includes('missed')) {
      reply =
        'Your missed doses cluster around 9:30 PM (Chrono-Mag 400). Enabling a 15-minute pre-dose alert in Settings > Reminder Preferences can help keep evening doses consistent.';
    } else if (lower.includes('symptom')) {
      reply =
        'Your recent self-reported entries include Mild Post-Training Fatigue (4/10) and Tension Headache (5/10). Neither triggered emergency warnings, though ongoing symptoms should be discussed with your clinician.';
    } else if (lower.includes('week') || lower.includes('summarize')) {
      reply =
        'Weekly Health Summary:\n• Adherence: 91% (25 of 27 scheduled doses taken)\n• Wellness Score: 88/100 (Steady Rhythm)\n• Next Appointment: Dr. Billy Cranston (Telehealth, Tomorrow)';
    }

    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: reply,
      timestamp: new Date().toISOString(),
      safetyNotice: 'Informational AI guidance only — not a medical diagnosis or prescription change.',
    };
  },
};
