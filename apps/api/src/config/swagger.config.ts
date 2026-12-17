import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger"

export function setupSwagger(app: INestApplication) {
    const config = new DocumentBuilder()
        .setTitle('LingoStep API')
        .setDescription('API documentation for LingoStep')
        .setVersion('1.0.0')
        .addBearerAuth()
        .build()

    const documentFactory = () => SwaggerModule.createDocument(app, config);

    SwaggerModule.setup('api/docs', app, documentFactory, {
        customSiteTitle: 'LingoStep API Documentation',
    });
}