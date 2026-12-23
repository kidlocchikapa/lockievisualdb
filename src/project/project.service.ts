import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from '../entities/project.entity';

@Injectable()
export class ProjectService {
  constructor(
    @InjectRepository(Project)
    private readonly repo: Repository<Project>,
  ) {}

  async create(data: Partial<Project>): Promise<Project> {
    const item = this.repo.create(data);
    return this.repo.save(item);
  }

  async findAll(onlyPublished = true): Promise<Project[]> {
    const where = onlyPublished ? { isPublished: true } : {};
    return this.repo.find({ where, order: { sortOrder: 'ASC', createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Project> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Project ${id} not found`);
    return item;
  }

  async update(id: string, data: Partial<Project>): Promise<Project> {
    const item = await this.findOne(id);
    Object.assign(item, data);
    return this.repo.save(item);
  }

  async remove(id: string): Promise<void> {
    const item = await this.findOne(id);
    await this.repo.remove(item);
  }
}
