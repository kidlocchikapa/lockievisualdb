import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import "reflect-metadata";
import { AppModule } from './app.module';
import { json } from 'express';
import * as fs from 'fs';
import * as path from 'path';

async function bootstrap() {
  // Ensure upload directories exist
  const uploadsDir = path.join(process.cwd(), 'uploads');
  const blogsDir = path.join(uploadsDir, 'blogs');

  try {
    if (!fs.existsSync(blogsDir)) {
      fs.mkdirSync(blogsDir, { recursive: true });
      console.log('Created uploads/blogs directory');
    }
  } catch (err) {
    console.error('Error creating upload directories:', err);
  }

  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Enable raw body for webhook signature verification
  });

  app.enableCors({
    origin: (origin, callback) => {
      // Allow localhost, known production domains, Vercel deployments, and Render
      const allowed =
        !origin ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        origin.includes('lockievisuals') ||
        origin.endsWith('.vercel.app') ||
        origin.includes('onrender.com');
      if (allowed) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Signature', 'x-loki-device'], // Signature for webhooks, x-loki-device for Ask Loki
  });

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  }));

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0'); // Listen on all network interfaces
}
bootstrap();