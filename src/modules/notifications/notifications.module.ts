import { Module } from '@nestjs/common';
import { SchedulerSettings } from '../../common/infrastructure/scheduler-settings';
import { AccountContactPort } from '../../common/ports/account-contact.port';
import { AccountsWalletModule } from '../accounts-wallet';
import { AuditModule } from '../audit/audit.module';
import { OutboxModule } from '../outbox';
import { NotificationsController } from './api/notifications.controller';
import { NotificationDispatcher } from './application/notification-dispatcher.service';
import {
  NOTIFICATION_CHANNEL_SENDERS,
  NotificationChannelSender,
} from './application/notification-channel-sender.port';
import { NotificationService } from './application/notification.service';
import { NotificationsSettings } from './application/notifications.settings';
import { PaymentNotificationHandler } from './application/payment-notification.handler';
import { AccountsContactAdapter } from './infrastructure/accounts-contact.adapter';
import {
  SimulatedEmailSender,
  SimulatedPushSender,
  SimulatedSmsSender,
} from './infrastructure/simulated-channel.senders';

@Module({
  imports: [OutboxModule, AccountsWalletModule, AuditModule],
  controllers: [NotificationsController],
  providers: [
    SchedulerSettings,
    NotificationsSettings,
    { provide: AccountContactPort, useClass: AccountsContactAdapter },
    SimulatedSmsSender,
    SimulatedPushSender,
    SimulatedEmailSender,
    {
      provide: NOTIFICATION_CHANNEL_SENDERS,
      useFactory: (
        sms: SimulatedSmsSender,
        push: SimulatedPushSender,
        email: SimulatedEmailSender,
      ): NotificationChannelSender[] => [sms, push, email],
      inject: [SimulatedSmsSender, SimulatedPushSender, SimulatedEmailSender],
    },
    NotificationService,
    PaymentNotificationHandler,
    NotificationDispatcher,
  ],
  exports: [NotificationService, NotificationDispatcher],
})
export class NotificationsModule {}
