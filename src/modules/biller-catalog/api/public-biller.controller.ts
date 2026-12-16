import { Controller, Get } from '@nestjs/common';
import { Public } from '../../../common/api/public.decorator';
import { BillerCatalogQuery } from '../application/biller-catalog.query';

@Controller('billers')
export class PublicBillerController {
  constructor(private readonly query: BillerCatalogQuery) {}

  @Get()
  @Public()
  async list() {
    return this.query.listActiveBillers();
  }
}
