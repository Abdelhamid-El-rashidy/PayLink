import { NotificationChannel } from '../domain/notification-channel';

export interface OutboundMessage {
  notificationId: string;
  recipient: string;
  subject: string;
  body: string;
}

export abstract class NotificationChannelSender {
  abstract readonly channel: NotificationChannel;
  abstract send(message: OutboundMessage): Promise<void>;
}

export const NOTIFICATION_CHANNEL_SENDERS = Symbol(
  'NOTIFICATION_CHANNEL_SENDERS',
);
