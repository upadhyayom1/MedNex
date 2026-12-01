import * as webPush from 'web-push';
import { env } from '../../config/env.js';

export class WebPushClient {
  constructor(options = {}) {
    this.subject = options.subject ?? env.VAPID_SUBJECT;
    this.publicKey = options.publicKey ?? env.VAPID_PUBLIC_KEY;
    this.privateKey = options.privateKey ?? env.VAPID_PRIVATE_KEY;
    this.webPushLib = options.webPushLib ?? webPush;
    this.configured = Boolean(this.publicKey && this.privateKey);

    if (this.configured && !options.webPushLib) {
      this.webPushLib.setVapidDetails(this.subject, this.publicKey, this.privateKey);
    }
  }

  isConfigured() {
    return this.configured;
  }

  async send(subscription, payloadObj) {
    if (!this.configured) {
      return { sent: false, expired: false, reason: 'VAPID_NOT_CONFIGURED' };
    }

    try {
      await this.webPushLib.sendNotification(subscription, JSON.stringify(payloadObj));
      return { sent: true, expired: false };
    } catch (err) {
      const statusCode = err?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        return { sent: false, expired: true, reason: `HTTP_${statusCode}` };
      }
      return {
        sent: false,
        expired: false,
        reason: statusCode ? `HTTP_${statusCode}` : 'PUSH_SEND_FAILED',
      };
    }
  }
}
