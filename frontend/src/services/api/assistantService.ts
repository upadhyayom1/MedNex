import { apiClient, getPaged } from './client';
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
    const convs = await getPaged<BackendConversation>('/assistant/conversations');
    const hydrated = await Promise.all(
      convs.map(async (c) => {
        const messages = await getPaged<BackendMessage>(
          `/assistant/conversations/${c.id}/messages`
        );
        return {
          id: c.id,
          title: c.title || 'Med-Core Consultation',
          updatedAt: c.updatedAt,
          messages: messages.map((m) => ({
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
  },

  async createConversation(title = 'New Health Consultation'): Promise<AssistantConversation> {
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
  },

  async sendMessage(conversationId: string, prompt: string): Promise<AssistantMessage[]> {
    const { data } = await apiClient.post<ApiEnvelope<{ userMessage: BackendMessage; assistantMessage: BackendMessage }>>(
      `/assistant/conversations/${conversationId}/messages`, { content: prompt }
    );
    return [data.data.userMessage, data.data.assistantMessage].map((message) => ({
      id: message.id,
      role: message.role === 'USER' ? 'user' : 'assistant',
      content: message.content,
      timestamp: message.createdAt,
      safetyNotice: message.role === 'ASSISTANT' ? 'Informational guidance only.' : undefined,
    }));
  },
};
