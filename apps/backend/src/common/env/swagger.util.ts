import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { shouldEnableSwagger } from './environment.util';

export function configureSwaggerIfAllowed(
  app: INestApplication,
  nodeEnv = process.env.NODE_ENV,
): boolean {
  if (!shouldEnableSwagger(nodeEnv)) {
    return false;
  }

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
  return true;
}
