import { Controller, Get, Post, Put, Delete, Body, Param, Query, UploadedFiles, UseInterceptors, UseGuards } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { ProjectService } from './project.service';
import { CreateProjectDto } from '../dto/create-project.dto';
import { UpdateProjectDto } from '../dto/update-project.dto';
import { JwtAuthGuard } from '../auth/jwt.auth-guard';
import { RolesGuard } from '../auth/roles.guards';
import { Roles, UserRole } from '../decolators';
import { uploadFileToNeonStorage } from '../utils/neonStorage';

const storageConfig = {
  storage: diskStorage({
    destination: './uploads/projects',
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      const ext = extname(file.originalname);
      cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    },
  }),
};

@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  async findAll(@Query('onlyPublished') onlyPublished?: string) {
    const showOnlyPublished = onlyPublished !== 'false';
    return this.projectService.findAll(showOnlyPublished);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.projectService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post()
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'coverImage', maxCount: 1 },
    { name: 'gallery', maxCount: 12 },
  ], storageConfig))
  async create(
    @UploadedFiles() files: { coverImage?: any[]; gallery?: any[] },
    @Body() body: CreateProjectDto,
  ) {
    const payload: any = { ...body };
    if (files?.coverImage?.[0]) {
      const f = files.coverImage[0];
      const localUrl = `/uploads/projects/${f.filename}`;
      const stored = await uploadFileToNeonStorage(f.path, 'projects').catch(() => null);
      payload.coverImage = stored || localUrl;
    }
    if (files?.gallery?.length) {
      const urls: string[] = [];
      for (const f of files.gallery) {
        const localUrl = `/uploads/projects/${f.filename}`;
        const stored = await uploadFileToNeonStorage(f.path, 'projects').catch(() => null);
        urls.push(stored || localUrl);
      }
      const existing = Array.isArray(payload.gallery) ? payload.gallery : [];
      payload.gallery = [...existing, ...urls];
    }
    // if gallery sent as JSON string in multipart
    if (typeof payload.gallery === 'string') {
      try { payload.gallery = JSON.parse(payload.gallery); } catch { payload.gallery = []; }
    }
    return this.projectService.create(payload);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Put(':id')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'coverImage', maxCount: 1 },
    { name: 'gallery', maxCount: 12 },
  ], storageConfig))
  async update(
    @Param('id') id: string,
    @UploadedFiles() files: { coverImage?: any[]; gallery?: any[] },
    @Body() body: UpdateProjectDto,
  ) {
    const payload: any = { ...body };
    if (files?.coverImage?.[0]) {
      const f = files.coverImage[0];
      const localUrl = `/uploads/projects/${f.filename}`;
      const stored = await uploadFileToNeonStorage(f.path, 'projects').catch(() => null);
      payload.coverImage = stored || localUrl;
    } else if (payload.coverImage === '') {
      // Explicit clear requested by admin UI.
      payload.coverImage = null;
    }
    if (typeof payload.gallery === 'string') {
      try { payload.gallery = JSON.parse(payload.gallery); } catch { /* keep as-is */ }
    }
    if (files?.gallery?.length) {
      const urls: string[] = [];
      for (const f of files.gallery) {
        const localUrl = `/uploads/projects/${f.filename}`;
        const stored = await uploadFileToNeonStorage(f.path, 'projects').catch(() => null);
        urls.push(stored || localUrl);
      }
      const existing = Array.isArray(payload.gallery) ? payload.gallery : [];
      payload.gallery = [...existing, ...urls];
    }
    return this.projectService.update(id, payload);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.projectService.remove(id);
    return { message: 'Project deleted successfully' };
  }
}
