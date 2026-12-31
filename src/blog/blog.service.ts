import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Blog, BlogReview } from '../entities';
import { ensureSlug } from '../utils/slug';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class BlogService {
    constructor(
        @InjectRepository(Blog)
        private blogRepository: Repository<Blog>,
        @InjectRepository(BlogReview)
        private reviewRepository: Repository<BlogReview>,
    ) { }

    private async uniqueSlug(base: string, ignoreId?: string): Promise<string> {
        const clean = ensureSlug(base, 'article');
        let candidate = clean;
        let n = 2;
        while (true) {
            const found = await this.blogRepository.findOne({ where: { slug: candidate } });
            if (!found || (ignoreId && found.id === ignoreId)) return candidate;
            candidate = `${clean}-${n++}`;
        }
    }

    private async ensureBlogSlug(item: Blog): Promise<Blog> {
        if (item.slug) return item;
        item.slug = await this.uniqueSlug(item.title || 'article', item.id);
        return this.blogRepository.save(item);
    }

    async create(blogData: Partial<Blog>): Promise<Blog> {
        const slug = await this.uniqueSlug((blogData as any).slug || blogData.title || 'article');
        const blog = this.blogRepository.create({ ...blogData, slug });
        return await this.blogRepository.save(blog);
    }

    async findAll(onlyPublished = true): Promise<Blog[]> {
        const where = onlyPublished ? { isPublished: true } : {};
        const items = await this.blogRepository.find({
            where,
            relations: ['reviews'],
            order: { createdAt: 'DESC' },
        });
        return Promise.all(items.map((b) => (b.slug ? Promise.resolve(b) : this.ensureBlogSlug(b))));
    }

    async findOne(idOrSlug: string): Promise<Blog> {
        let blog: Blog | null = null;
        if (UUID_RE.test(idOrSlug)) {
            blog = await this.blogRepository.findOne({ where: { id: idOrSlug }, relations: ['reviews'] });
        }
        if (!blog) {
            blog = await this.blogRepository.findOne({ where: { slug: idOrSlug }, relations: ['reviews'] });
        }
        if (!blog) {
            throw new NotFoundException(`Blog with ID ${idOrSlug} not found`);
        }
        if (!blog.slug) blog = await this.ensureBlogSlug(blog);
        return blog;
    }

    async update(id: string, blogData: Partial<Blog>): Promise<Blog> {
        const blog = await this.findOne(id);
        const next: Partial<Blog> = { ...blogData };
        if (typeof blogData.title === 'string' && blogData.title.trim() && blogData.title.trim() !== blog.title) {
            next.slug = await this.uniqueSlug(blogData.title, blog.id);
        } else if (typeof (blogData as any).slug === 'string' && (blogData as any).slug.trim()) {
            next.slug = await this.uniqueSlug((blogData as any).slug, blog.id);
        }
        Object.assign(blog, next);
        return await this.blogRepository.save(blog);
    }

    async remove(id: string): Promise<void> {
        const blog = await this.findOne(id);
        await this.blogRepository.remove(blog);
    }

    async addReview(blogId: string, reviewData: Partial<BlogReview>): Promise<BlogReview> {
        const blog = await this.findOne(blogId);
        const review = this.reviewRepository.create({
            ...reviewData,
            blogId: blog.id,
        });
        return await this.reviewRepository.save(review);
    }
}
