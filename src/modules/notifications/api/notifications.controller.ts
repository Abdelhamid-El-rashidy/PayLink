import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { ForbiddenError } from '../../../common/domain/errors';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { NotificationService } from '../application/notification.service';
import { NotificationEntity } from '../infrastructure/notification.entity';
import {
  NotificationPageDto,
  NotificationPageQueryDto,
  NotificationSearchQueryDto,
  NotificationViewDto,
} from './notifications.dto';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('me')
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({ summary: 'List my notifications, newest first' })
  @ApiResponse({ status: 200, type: NotificationPageDto })
  async mine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: NotificationPageQueryDto,
  ): Promise<NotificationPageDto> {
    if (!user.accountId) {
      throw new ForbiddenError('This user has no account', 'NO_ACCOUNT');
    }
    const result = await this.notifications.listForAccount(
      user.accountId,
      query.page ?? 1,
      query.pageSize ?? 20,
    );
    return { ...result, items: result.items.map(toView) };
  }

  @Get()
  @Roles(Role.SUPPORT, Role.ADMIN)
  @ApiOperation({
    summary: 'Find the notifications sent for a payment reference',
  })
  @ApiResponse({ status: 200, type: [NotificationViewDto] })
  async byPayment(
    @Query() query: NotificationSearchQueryDto,
  ): Promise<NotificationViewDto[]> {
    const rows = await this.notifications.listForPayment(query.paymentRef);
    return rows.map(toView);
  }

  @Post(':id/resend')
  @Roles(Role.SUPPORT)
  @ApiOperation({ summary: 'Manually resend an undelivered notification' })
  @ApiResponse({ status: 201, type: NotificationViewDto })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  @ApiResponse({ status: 409, description: 'Notification is not undelivered' })
  async resend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<NotificationViewDto> {
    const saved = await this.notifications.resend(id, {
      credentialId: user.credentialId,
      role: user.role,
    });
    return toView(saved);
  }
}

function toView(entity: NotificationEntity): NotificationViewDto {
  return {
    id: entity.id,
    paymentRef: entity.paymentRef,
    eventType: entity.eventType,
    channel: entity.channel,
    subject: entity.subject,
    body: entity.body,
    state: entity.state,
    retryCount: entity.retryCount,
    createdAt: entity.createdAt,
    deliveredAt: entity.deliveredAt,
  };
}
