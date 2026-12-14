import './common/env/load-env';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { EnvironmentSafetyService } from './common/environment-safety.service';
import { isProductionOrPilotEnv } from './common/env/environment.util';
import { configureSwaggerIfAllowed } from './common/env/swagger.util';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Enable graceful shutdown lifecycle hooks (SIGINT, SIGTERM)
  app.enableShutdownHooks();

  // Validate environment safety on startup
  const envSafety = app.get(EnvironmentSafetyService);
  const validation = envSafety.validateEnvironment();

  if (!validation.isValid) {
    logger.warn(`Environment Validation Warning: Missing required variables: ${validation.missingRequired.join(', ')}`);
  } else {
    logger.log(`Environment validated cleanly (Tier: ${validation.environment}, PilotMode: ${validation.isPilotModeEnabled})`);
  }

  // Enforce production safety assertion in PRODUCTION and PILOT environments
  if (validation.environment === 'PRODUCTION' || validation.environment === 'PILOT') {
    envSafety.assertProductionSafety();
  }

  // Configure Express proxy trust strictly for known hosting proxy hop (e.g., Render single reverse proxy)
  const trustProxyRaw = (process.env.TRUST_PROXY || '').trim().toLowerCase();
  const expressApp = app.getHttpAdapter().getInstance();
  if (trustProxyRaw === '0' || trustProxyRaw === 'false') {
    expressApp.set('trust proxy', false);
  } else if (trustProxyRaw === '1' || trustProxyRaw === 'true') {
    expressApp.set('trust proxy', 1);
  } else if (validation.environment === 'PRODUCTION' || validation.environment === 'PILOT') {
    expressApp.set('trust proxy', 1);
  } else {
    expressApp.set('trust proxy', false);
  }

  // Parse HttpOnly session cookies for browser authentication
  app.use(cookieParser());

  // Enable CORS with credentials for configured frontend origin(s); never allow '*' with credentials
  const rawOrigins = process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o.length > 0 && o !== '*');

  if (allowedOrigins.length === 0 && !isProductionOrPilotEnv()) {
    allowedOrigins.push('http://localhost:3000');
  }

  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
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

  // OpenAPI / Swagger setup (strictly disabled in PRODUCTION and PILOT)
  const swaggerEnabled = configureSwaggerIfAllowed(app);

  const port = process.env.PORT || 4000;
  await app.listen(port, '0.0.0.0');
  logger.log(`==================================================`);
  if (validation.environment === 'PRODUCTION' || validation.environment === 'PILOT') {
    logger.log(`Health Center Hub Backend API listening on port ${port} (prefix: /api, tier: ${validation.environment})`);
  } else {
    logger.log(`Health Center Hub Backend API running on: http://localhost:${port}/api`);
    if (swaggerEnabled) {
      logger.log(`OpenAPI Swagger Documentation: http://localhost:${port}/api/docs`);
    }
  }
  logger.log(`==================================================`);
}

bootstrap();
