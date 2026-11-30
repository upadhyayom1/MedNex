import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_CONVERSATIONS } from '@/store/demoStore';
import { ApiEnvelope, AssistantConversation, AssistantMessage } from '@/types';

export const assistantService = {
  async listConversations(): Promise<AssistantConversation[]> {
    if (IS_DEMO_MODE) return [...INITIAL_CONVERSATIONS];
    const res = await apiClient.get<ApiEnvelope<AssistantConversation[]>>('/assistant/conversations');
    return res.data.data;
  },

  async sendMessage(conversationId: string, prompt: string): Promise<AssistantMessage> {
    if (IS_DEMO_MODE) {
      const lower = prompt.toLowerCase();
      let reply =
        'I have reviewed your active Ranger Med-Core telemetry. Your current 7-day capsule adherence is 91%, and your Wellness Score is 88/100. Let me know if you want a breakdown of your schedule or recent symptoms.';

      if (lower.includes('schedule') || lower.includes('capsule')) {
        reply =
          'Your active Power Capsules:\n• Morphin-D3 Complex (2000 IU) — 08:00 AM daily\n• CardioShield Omega (1000 mg) — 1:00 PM & 8:00 PM\n• Chrono-Mag 400 (400 mg) — 9:30 PM daily\n\nPlease follow your prescribing doctor’s exact instructions for any timing changes.';
      } else if (lower.includes('missing') || lower.includes('missed')) {
        reply =
          'Your missed doses cluster around 9:30 PM (Chrono-Mag 400). Enabling a 15-minute pre-dose alert in Settings > Reminder Settings can reduce late-evening misses.';
      } else if (lower.includes('symptom')) {
        reply =
          'Your recent self-reported entries include Mild Post-Training Fatigue (4/10) and Tension Headache (5/10). Neither triggered emergency red flags, though persistent symptoms should be reviewed with a clinician.';
      } else if (lower.includes('week') || lower.includes('summarize')) {
        reply =
          'Weekly Health Summary:\n• Adherence: 91% (25 of 27 scheduled doses taken)\n• Wellness Score: 88/100 (Strong Morphin Alignment)\n• Upcoming Appointment: Dr. Billy Cranston (Telehealth, Tomorrow)';
      }

      return {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
        safetyNotice: 'Informational AI guidance only — not a medical diagnosis or prescription change.',
      };
    }

    const res = await apiClient.post<ApiEnvelope<AssistantMessage>>(
      `/assistant/conversations/${conversationId}/messages`,
      { content: prompt }
    );
    return res.data.data;
  },
};
