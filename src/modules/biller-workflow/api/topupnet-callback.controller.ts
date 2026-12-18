import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/api/public.decorator';
import { TopUpNetCallbackService } from '../application/topupnet-callback.service';
import {
  TopUpNetCallbackDto,
  TopUpNetCallbackResponseDto,
} from './topupnet-callback.dto';
import { TopUpNetSignatureGuard } from './topupnet-signature.guard';

@ApiTags('callbacks')
@Controller('callbacks')
export class TopUpNetCallbackController {
  constructor(private readonly callbacks: TopUpNetCallbackService) {}

  @Post('topupnet')
  @Public()
  @UseGuards(TopUpNetSignatureGuard)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Receive the asynchronous result of a TopUpNet top-up',
    description:
      'Authenticated with an HMAC-SHA256 signature of the body in the X-TopUpNet-Signature header instead of a user token.',
  })
  @ApiResponse({ status: 200, type: TopUpNetCallbackResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid callback signature' })
  async receive(
    @Body() body: TopUpNetCallbackDto,
  ): Promise<TopUpNetCallbackResponseDto> {
    const resolution = await this.callbacks.handle(body);
    return { received: true, resolution };
  }
}
