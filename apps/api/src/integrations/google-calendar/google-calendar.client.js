import { env } from '../../config/env.js';

export class GoogleCalendarError extends Error {
  constructor(message, { statusCode, code, retryable = false } = {}) {
    super(message);
    this.name = 'GoogleCalendarError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export class GoogleCalendarClient {
  constructor(options = {}) {
    this.clientId = options.clientId ?? env.GOOGLE_CLIENT_ID;
    this.clientSecret = options.clientSecret ?? env.GOOGLE_CLIENT_SECRET;
    this.redirectUri = options.redirectUri ?? env.GOOGLE_REDIRECT_URI;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.authBaseUrl = options.authBaseUrl ?? 'https://accounts.google.com/o/oauth2/v2/auth';
    this.tokenUrl = options.tokenUrl ?? 'https://oauth2.googleapis.com/token';
    this.apiBaseUrl = options.apiBaseUrl ?? 'https://www.googleapis.com/calendar/v3';
  }

  isConfigured() {
    return Boolean(this.clientId && this.clientSecret);
  }

  buildAuthorizationUrl({ state, codeChallenge, scopes }) {
    const params = new URLSearchParams({
      client_id: this.clientId || 'unconfigured-client-id',
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `${this.authBaseUrl}?${params.toString()}`;
  }

  async exchangeCode({ code, codeVerifier }) {
    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
    });

    const response = await this.fetchImpl(this.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!response.ok) {
      throw new GoogleCalendarError('Failed to exchange Google OAuth code', {
        statusCode: response.status,
        code: 'OAUTH_EXCHANGE_FAILED',
      });
    }

    const json = await response.json();
    if (!json.access_token) {
      throw new GoogleCalendarError('Google OAuth response missing access_token', {
        statusCode: 502,
        code: 'OAUTH_INVALID_RESPONSE',
      });
    }
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token ?? null,
      expiresIn: json.expires_in ?? 3600,
      scope: json.scope ?? '',
    };
  }

  async refreshAccessToken(refreshToken) {
    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    const response = await this.fetchImpl(this.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!response.ok) {
      let errCode = 'TOKEN_REFRESH_FAILED';
      try {
        const errJson = await response.json();
        if (errJson?.error === 'invalid_grant') {
          errCode = 'TOKEN_REVOKED';
        }
      } catch {
        // Ignore parse failures
      }
      throw new GoogleCalendarError('Failed to refresh Google OAuth token', {
        statusCode: response.status,
        code: errCode,
        retryable: response.status >= 500 || response.status === 429,
      });
    }

    const json = await response.json();
    return {
      accessToken: json.access_token,
      expiresIn: json.expires_in ?? 3600,
    };
  }

  async revokeToken(token) {
    if (!token) return;
    await this.fetchImpl(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: 'POST',
    }).catch(() => {});
  }

  async requestCalendar(accessToken, path, { method = 'GET', body } = {}) {
    const response = await this.fetchImpl(`${this.apiBaseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    if (response.status === 401) {
      throw new GoogleCalendarError('Google Calendar token unauthorized/revoked', {
        statusCode: 401,
        code: 'TOKEN_REVOKED',
      });
    }
    if (response.status === 410) {
      throw new GoogleCalendarError('Google Calendar syncToken expired', {
        statusCode: 410,
        code: 'SYNC_TOKEN_EXPIRED',
      });
    }
    if (response.status === 429 || response.status >= 500) {
      throw new GoogleCalendarError('Google Calendar rate limited or unavailable', {
        statusCode: response.status,
        code: response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        retryable: true,
      });
    }
    if (response.status === 404 || response.status === 204) {
      return null;
    }
    if (!response.ok) {
      throw new GoogleCalendarError(`Google Calendar API error ${response.status}`, {
        statusCode: response.status,
        code: 'CALENDAR_API_ERROR',
      });
    }

    return response.json();
  }

  async createEvent(accessToken, calendarId, eventPayload) {
    return this.requestCalendar(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events`,
      { method: 'POST', body: eventPayload },
    );
  }

  async updateEvent(accessToken, calendarId, eventId, eventPayload) {
    return this.requestCalendar(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'PUT', body: eventPayload },
    );
  }

  async deleteEvent(accessToken, calendarId, eventId) {
    return this.requestCalendar(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' },
    );
  }

  async listChangedEvents(accessToken, calendarId, { syncToken, timeMin } = {}) {
    const params = new URLSearchParams({ singleEvents: 'true', maxResults: '100' });
    if (syncToken) {
      params.set('syncToken', syncToken);
    } else if (timeMin) {
      params.set('timeMin', timeMin.toISOString());
    }
    return this.requestCalendar(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
      { method: 'GET' },
    );
  }
}
