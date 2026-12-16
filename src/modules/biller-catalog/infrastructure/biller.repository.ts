import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BillerEntity } from './biller.entity';

@Injectable()
export class BillerRepository {
  constructor(
    @InjectRepository(BillerEntity)
    private readonly repo: Repository<BillerEntity>,
  ) {}

  findById(id: string): Promise<BillerEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  findAllActive(): Promise<BillerEntity[]> {
    return this.repo.find({
      where: { active: true },
      relations: ['services', 'services.fields'],
      order: { createdAt: 'ASC' },
    });
  }

  findAll(): Promise<BillerEntity[]> {
    return this.repo.find({ relations: ['services', 'services.fields'] });
  }

  async save(entity: BillerEntity): Promise<BillerEntity> {
    return this.repo.save(entity);
  }

  create(data: Partial<BillerEntity>): BillerEntity {
    return this.repo.create(data);
  }
}
