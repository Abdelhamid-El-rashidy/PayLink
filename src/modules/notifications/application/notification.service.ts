import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { ConflictError, NotFoundError } from '../../../common/domain/errors';
import {
  DomainEvent,
  PaymentEventPayload,
} from '../../../common/events/payment-events';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { AccountContactPort } from '../../../common/ports/account-contact.port';
import { AuditLogService } from '../../audit';
import {
  NotificationChannel,
  NotificationState,
} from '../domain/notification-channel';
import {
  renderMessage,
  shouldNotifyFor,
} from '../domain/notification-templates';
import { NotificationEntity } from '../infrastructure/notification.entity';
import { NotificationsSettings } from './notifications.settings';

export interface NotificationPage {
  items: NotificationEntity[];
  page: number;
  pageSize: number;
  total: number;
}

@Injectable()
export class NotificationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly contacts: AccountContactPort,
    private readonly audit: AuditLogService,
    private readonly settings: NotificationsSettings,
  ) {}

  async enqueueForPaymentEvent(event: DomainEvent): Promise<number> {
    const payload = event.payload as PaymentEventPayload;
    if (!shouldNotifyFor(event.type, payload)) return 0;
    const contact = await this.contacts.getContact(payload.accountId);
    if (!contact) return 0;
    const now = this.clock.now();
    const rows: Partial<NotificationEntity>[] = [];
    for (const channel of this.settings.enabledChannels) {
      const recipient = this.recipientFor(channel, contact);
      const message = renderMessage(event.type, channel, payload);
      if (!recipient || !message) continue;
      rows.push({
        accountId: payload.accountId,
        paymentRef: payload.paymentRef,
        eventType: event.type,
        channel,
        recipient,
        subject: message.subject,
        body: message.body,
        state: NotificationState.PENDING,
        retryCount: 0,
        nextAttemptAt: now,
      });
    }
    if (rows.length === 0) return 0;
    const result = await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(NotificationEntity)
      .values(rows)
      .orIgnore()
      .execute();
    return result.identifiers.length;
  }

  async listForAccount(
    accountId: string,
    page: number,
    pageSize: number,
  ): Promise<NotificationPage> {
    const [items, total] = await this.dataSource
      .getRepository(NotificationEntity)
      .findAndCount({
        where: { accountId },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
    return { items, page, pageSize, total };
  }

  async listForPayment(paymentRef: string): Promise<NotificationEntity[]> {
    return this.dataSource.getRepository(NotificationEntity).find({
      where: { paymentRef },
      order: { createdAt: 'ASC' },
    });
  }

  async resend(
    notificationId: string,
    actor: { credentialId: string; role: string },
  ): Promise<NotificationEntity> {
    return this.uow.run(async (tx) => {
      const repository = tx.getRepository(NotificationEntity);
      const notification = await repository.findOne({
        where: { id: notificationId },
      });
      if (!notification) {
        throw new NotFoundError(
          'Notification not found',
          'NOTIFICATION_NOT_FOUND',
        );
      }
      if (notification.state !== NotificationState.UNDELIVERED) {
        throw new ConflictError(
          'Only undelivered notifications can be resent',
          'NOTIFICATION_NOT_UNDELIVERED',
        );
      }
      const before = {
        state: notification.state,
        retryCount: notification.retryCount,
      };
      notification.state = NotificationState.PENDING;
      notification.retryCount = 0;
      notification.nextAttemptAt = this.clock.now();
      notification.lockedUntil = null;
      notification.lastError = null;
      const saved = await repository.save(notification);
      await this.audit.record(
        {
          actorId: actor.credentialId,
          actorRole: actor.role,
          action: 'NOTIFICATION_RESEND',
          entityType: 'notification',
          entityId: notification.id,
          oldValue: before,
          newValue: { state: saved.state, retryCount: saved.retryCount },
          referenceId: notification.paymentRef ?? undefined,
        },
        tx,
      );
      return saved;
    });
  }

  private recipientFor(
    channel: NotificationChannel,
    contact: { accountId: string; phone: string; email?: string },
  ): string | null {
    if (channel === NotificationChannel.SMS) return contact.phone || null;
    if (channel === NotificationChannel.PUSH) return contact.accountId;
    return contact.email ?? null;
  }
}
