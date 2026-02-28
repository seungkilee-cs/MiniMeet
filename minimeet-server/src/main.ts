import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  // Environment-based CORS configuration
  const isProduction = process.env.NODE_ENV === 'production';
  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
    : undefined;

  app.enableCors({
    origin: isProduction
      ? corsOrigins || false // Production: use whitelist or deny all
      : true, // Development: allow all origins
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  // Add global validation pipeline
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip non-validated properties
      forbidNonWhitelisted: true, // Reject extra properties
      transform: true, // Auto-transform types
      disableErrorMessages: false, // Keep errors for development
    }),
  );

  // Swagger / OpenAPI documentation (non-production only)
  if (process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('MiniMeet API')
      .setDescription('REST API for the MiniMeet real-time video chat application')
      .setVersion('1.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'JWT',
      )
      .addTag('auth', 'Authentication & session management')
      .addTag('users', 'User management')
      .addTag('rooms', 'Room management')
      .addTag('messages', 'Message management')
      .addTag('search', 'Full-text search')
      .addTag('analytics', 'Analytics & metrics')
      .addTag('health', 'Health checks')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
    logger.log('Swagger UI available at /api/docs');

    // Scalar — modern, interactive API reference
    app.use(
      '/api/scalar',
      apiReference({
        content: JSON.stringify(document),
        theme: 'purple',
      }),
    );
    logger.log('Scalar API reference available at /api/scalar');
  }

  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
}
void bootstrap();
