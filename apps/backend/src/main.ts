import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as dotenv from 'dotenv';
import { AppModule } from './app.module';

dotenv.config({ path: '../../.env' });

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS for frontend integration
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Global API Prefix
  app.setGlobalPrefix('api');

  // OpenAPI / Swagger setup
  const config = new DocumentBuilder()
    .setTitle('Health Center Hub API')
    .setDescription(
      'Patient-centered healthcare platform REST API providing consent-based access, authentication, and role management.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`\n🏥 Health Center Hub Backend API running on: http://localhost:${port}/api/v1`);
  console.log(`📘 OpenAPI Swagger Documentation: http://localhost:${port}/api/docs\n`);
}

bootstrap();
