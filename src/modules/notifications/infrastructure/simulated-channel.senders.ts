import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../domain/notification-channel';
import {
  NotificationChannelSender,
  OutboundMessage,
} from '../application/notification-channel-sender.port';
import { NotificationsSettings } from '../application/notifications.settings';

abstract class SimulatedChannelSender extends NotificationChannelSender {
  protected readonly logger = new Logger(this.constructor.name);

  constructor(private readonly settings: NotificationsSettings) {
    super();
  }

  async send(message: OutboundMessage): Promise<void> {
    if (this.settings.failingChannels.includes(this.channel)) {
      throw new Error(`${this.channel} provider is unavailable`);
    }
    this.logger.log(
      `${this.channel} to ${mask(message.recipient)}: ${message.subject}`,
    );
  }
}

function mask(recipient: string): string {
  if (recipient.length <= 4) return '****';
  return `${'*'.repeat(recipient.length - 4)}${recipient.slice(-4)}`;
}

@Injectable()
export class SimulatedSmsSender extends SimulatedChannelSender {
  readonly channel = NotificationChannel.SMS;

  constructor(settings: NotificationsSettings) {
    super(settings);
  }
}

@Injectable()
export class SimulatedPushSender extends SimulatedChannelSender {
  readonly channel = NotificationChannel.PUSH;

  constructor(settings: NotificationsSettings) {
    super(settings);
  }
}

@Injectable()
export class SimulatedEmailSender extends SimulatedChannelSender {
  readonly channel = NotificationChannel.EMAIL;

  constructor(settings: NotificationsSettings) {
    super(settings);
  }
}
