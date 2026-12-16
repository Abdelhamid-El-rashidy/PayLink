import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BillerServiceEntity } from './biller-service.entity';

@Injectable()
export class BillerServiceRepository {
  constructor(
    @InjectRepository(BillerServiceEntity)
    private readonly repo: Repository<BillerServiceEntity>,
  ) {}

  findById(id: string): Promise<BillerServiceEntity | null> {
    return this.repo.findOne({
      where: { id },
      relations: ['biller', 'fields'],
    });
  }

  findByIdWithBiller(id: string): Promise<BillerServiceEntity | null> {
    return this.repo.findOne({
      where: { id },
      relations: ['biller', 'fields'],
    });
  }

  async save(entity: BillerServiceEntity): Promise<BillerServiceEntity> {
    return this.repo.save(entity);
  }

  create(data: Partial<BillerServiceEntity>): BillerServiceEntity {
    return this.repo.create(data);
  }
}
