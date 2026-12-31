import { Controller, Get, Req, Res, NotFoundException } from '@nestjs/common';
import { Request, Response } from 'express';
import { getNeonStorageObject, isNeonStorageEnabled } from '../utils/neonStorage';

@Controller('media')
export class MediaController {
  @Get(':folder/:name')
  async get(@Req() req: Request, @Res() res: Response) {
    const raw = (req.path || '').replace(/^\/media\//, '');
    const key = decodeURIComponent(raw);
    if (!key) throw new NotFoundException('Media key missing');
    if (!isNeonStorageEnabled()) throw new NotFoundException('Media storage not configured');
    const obj = await getNeonStorageObject(key).catch(() => null);
    if (!obj?.body) throw new NotFoundException('Media object not found');
    const ext = (key.split('.').pop() || '').toLowerCase();
    const types: Record<string,string> = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', gif:'image/gif', webp:'image/webp', svg:'image/svg+xml', mp4:'video/mp4' };
    res.setHeader('Content-Type', obj.contentType || types[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    const body: any = obj.body;
    if (typeof body.pipe === 'function') {
      body.pipe(res);
      return;
    }
    if (typeof body.transformToByteArray === 'function') {
      const bytes = await body.transformToByteArray();
      res.end(Buffer.from(bytes));
      return;
    }
    if (Buffer.isBuffer(body)) {
      res.end(body);
      return;
    }
    res.end(body);
  }
}
