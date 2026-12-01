import type Database from 'better-sqlite3';
import nodemailer, { type Transporter } from 'nodemailer';

import { EMAIL_ENABLED, SMTP_CONFIG, type SmtpConfig } from '../config/env.js';
import type {
  EmailContent,
  NotificationChannel,
  PendingNotification,
} from './notifications.js';

/**
 * E-mail delivery (`ADR-05`, extended for the optional confirmation message).
 *
 * One single message is sent, when the client confirms the producer's offer,
 * and it carries the basket reference. That is the whole point: a visitor who
 * closes the browser and loses the device cookie (`ADR-10`) still has a written
 * trace of the order they committed to.
 *
 * The transport is created once and reused. `deliver` is synchronous by
 * contract (the other channels write inside a transaction), so the send is
 * fired and not awaited: the API answers immediately, and a slow or dead SMTP
 * server cannot stall a basket confirmation.
 */
export class EmailChannel implements NotificationChannel {
  readonly name = 'email';

  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      // `false` on 587 means STARTTLS is negotiated after the greeting.
      secure: config.secure,
      auth: { user: config.user, pass: config.password },
    });
  }

  deliver(_db: Database.Database, notification: PendingNotification): void {
    const content = notification.email;
    if (!content) {
      return;
    }

    void this.send(content);
  }

  private async send(content: EmailContent): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.config.from,
        to: content.to,
        subject: content.subject,
        text: content.text,
      });
    } catch (error) {
      // Never let a mail failure surface as a failed order: the basket is
      // already confirmed, and the in-app bell still holds the state change.
      console.error('[email] confirmation message could not be sent:', error);
    }
  }
}

/**
 * Build the channel list used by the app.
 *
 * Without SMTP configuration the e-mail channel is simply absent, so a
 * developer without a mail account still runs the full prototype.
 */
export function buildNotificationChannels(): NotificationChannel[] {
  if (!EMAIL_ENABLED || !SMTP_CONFIG) {
    return [];
  }

  return [new EmailChannel(SMTP_CONFIG)];
}
