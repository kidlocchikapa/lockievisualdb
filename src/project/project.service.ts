import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from '../entities/project.entity';
import { ensureSlug } from '../utils/slug';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ProjectService {
  constructor(
    @InjectRepository(Project)
    private readonly repo: Repository<Project>,
  ) {}

  private async uniqueSlug(base: string, ignoreId?: string): Promise<string> {
    const clean = ensureSlug(base, 'project');
    let candidate = clean;
    let n = 2;
    while (true) {
      const found = await this.repo.findOne({ where: { slug: candidate } });
      if (!found || (ignoreId && found.id === ignoreId)) return candidate;
      candidate = `${clean}-${n++}`;
    }
  }

  private async ensureProjectSlug(item: Project): Promise<Project> {
    if (item.slug) return item;
    const slug = await this.uniqueSlug(item.title || 'project', item.id);
    item.slug = slug;
    return this.repo.save(item);
  }

  async create(data: Partial<Project>): Promise<Project> {
    const slug = await this.uniqueSlug((data as any).slug || data.title || 'project');
    const item = this.repo.create({ ...data, slug });
    return this.repo.save(item);
  }

  async findAll(onlyPublished = true): Promise<Project[]> {
    const where = onlyPublished ? { isPublished: true } : {};
    const items = await this.repo.find({ where, order: { sortOrder: 'ASC', createdAt: 'DESC' } });
    // Lazy backfill for legacy rows without slugs.
    return Promise.all(items.map((p) => (p.slug ? Promise.resolve(p) : this.ensureProjectSlug(p))));
  }

  async findOne(idOrSlug: string): Promise<Project> {
    let item: Project | null = null;
    if (UUID_RE.test(idOrSlug)) {
      item = await this.repo.findOne({ where: { id: idOrSlug } });
    }
    if (!item) {
      item = await this.repo.findOne({ where: { slug: idOrSlug } });
    }
    if (!item) throw new NotFoundException(`Project ${idOrSlug} not found`);
    if (!item.slug) item = await this.ensureProjectSlug(item);
    return item;
  }

  async update(id: string, data: Partial<Project>): Promise<Project> {
    const item = await this.findOne(id);
    const next: Partial<Project> = { ...data };
    if (typeof data.title === 'string' && data.title.trim() && data.title.trim() !== item.title) {
      next.slug = await this.uniqueSlug(data.title, item.id);
    } else if (typeof (data as any).slug === 'string' && (data as any).slug.trim()) {
      next.slug = await this.uniqueSlug((data as any).slug, item.id);
    }
    Object.assign(item, next);
    return this.repo.save(item);
  }

  async remove(id: string): Promise<void> {
    const item = await this.findOne(id);
    await this.repo.remove(item);
  }
}
