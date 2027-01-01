import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { MailerModule } from '@nestjs-modules/mailer';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ClassSerializerInterceptor } from '@nestjs/common';

import { LoggerOptions } from 'typeorm';

import * as entities from './entities'; // Ensure these are all classes (not objects/functions)
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import * as path from 'path';


// Modules
import { AuthModule } from './auth/auth.module';
import { FeedbackModule } from './feedback/feedback.module';
import { BookingModule } from './bookings/bookings.module';
import { AdminModule } from './admin/admin.module';
import { BlogModule } from './blog/blog.module';

// Services and Controllers
import { EmailModule } from './email.module';
import { ContactModule } from './contact/contact.module';
import { ServiceModule } from './service/service.module';
import { PaymentModule } from './payment/payment.module';
import { ProjectModule } from './project/project.module';
import { MediaModule } from './media/media.module';

// AI Assistant
import { LokiModule } from './loki/loki.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '.env.development', '.env.production'],
    }),

    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host = config.get<string>('SMTP_HOST');
        const port = Number(config.get<string>('SMTP_PORT') || 587);
        const secureEnv = config.get<string>('SMTP_SECURE');
        const secure = secureEnv === undefined || secureEnv === ''
          ? port === 465
          : String(secureEnv).toLowerCase() === 'true';
        const user = config.get<string>('EMAIL_USER');
        const pass = config.get<string>('EMAIL_PASSWORD');
        if (!host || !user || !pass) {
          return {
            transport: { jsonTransport: true },
            defaults: { from: `"Lockie Visuals" <${user || 'no-reply@lockievisuals.me'}>` },
          };
        }
        return {
          transport: {
            host,
            port,
            secure,
            auth: { user, pass },
            connectionTimeout: 20000,
            greetingTimeout: 20000,
            socketTimeout: 30000,
            tls: {
              servername: host,
              minVersion: 'TLSv1.2',
            },
          },
          defaults: {
            from: `"Lockie Visuals" <${user}>`,
          },
        };
      },
    }),

    ServeStaticModule.forRoot({
      rootPath: path.join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
      serveStaticOptions: {
        index: false,
        redirect: false,
      },
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const isProduction = configService.get<string>('NODE_ENV') === 'production';

        const baseConfig = {
          type: 'postgres' as const,
          logging: isProduction ? ['error'] as LoggerOptions : true,
          entities: Object.values(entities) as (Function | string)[],
          autoLoadEntities: true,
          synchronize: !isProduction && !configService.get<boolean>('DB_MIGRATIONS'),
          migrations: ['dist/migrations/*.js'],
          migrationsRun: configService.get<boolean>('DB_MIGRATIONS', false),
          retryAttempts: 10,
          retryDelay: 5000,
        };

        if (isProduction) {
          return {
            ...baseConfig,
            url: configService.get<string>('DATABASE_URL'),
          ssl: {
            rejectUnauthorized: false,
          },
          extra: {
            connectionTimeoutMillis: 60000,
          },
          migrationsRun: true,
          synchronize: true,
          };
        }

        return {
          ...baseConfig,
          host: configService.get<string>('DB_HOST', 'localhost'),
          port: configService.get<number>('DB_PORT', 5432),
          username: configService.get<string>('DB_USERNAME'),
          password: configService.get<string>('DB_PASSWORD'),
          database: configService.get<string>('DB_NAME'),
        };
      },
    }),

    EmailModule,

    // App feature modules
    AuthModule,
    FeedbackModule,
    BookingModule,
    AdminModule,
    BlogModule,
    ContactModule,
    ServiceModule,
    PaymentModule,
    ProjectModule,
    MediaModule,
    LokiModule,

    // Single entity for contact module
  ],

  controllers: [],

  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
  ],

})
export class AppModule { }
