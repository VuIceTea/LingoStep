import { httpFixture } from './fixtures.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupSwagger } from '../src/config/swagger.config.js';

describe('Swagger (e2e)', () => {
  let app: INestApplication<App>;
  beforeAll(async () => {
    const moduleFixture = await httpFixture(Test.createTestingModule({
      imports: [AppModule],
    }))
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    setupSwagger(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should serve Swagger UI', async () => {
    await request(app.getHttpServer())
      .get('/api/docs')
      .expect('Content-Type', /html/)
      .expect(200);
  });

  it('should return OpenAPI documentation', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(response.body.info.title).toBe('LingoStep API');
    expect(response.body.info.version).toBe('1.0.0');
    expect(response.body.paths).toBeDefined();
  });

  it('should document JWT bearer authentication', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(response.body.components.securitySchemes.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(response.body.paths['/api/v1/me'].get.security).toEqual([
      { bearer: [] },
    ]);
  });

  async function getDocumentedPaths() {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    return response.body.paths;
  }

  it('should document login request body', async () => {
    const paths = await getDocumentedPaths();
    const login = paths['/api/v1/auth/login'].post;
    const schema = login.requestBody.content['application/json'].schema;

    expect(schema.properties.email.type).toBe('string');
    expect(schema.properties.password.type).toBe('string');
    expect(schema.required).toEqual(
      expect.arrayContaining(['email', 'password']),
    );
  });

  it('should document registration responses', async () => {
    const paths = await getDocumentedPaths();
    const responses = paths['/api/v1/auth/register'].post.responses;

    for (const status of ['201', '400', '409']) {
      const response = responses[status];
      expect(response.description).toMatch(/\S/);
      expect(response.content['application/json'].schema).toBeDefined();
    }
  });

  it('should document exam type query parameters', async () => {
    const paths = await getDocumentedPaths();
    const parameters = paths['/api/v1/admin/exam-types'].get.parameters;

    function querySchema(name: string) {
      const parameter = parameters.find(
        (item: { name: string }) => item.name === name,
      );
      expect(parameter).toMatchObject({ name, in: 'query', required: false });
      return parameter.schema;
    }

    expect(querySchema('search')).toMatchObject({
      type: 'string',
      maxLength: 150,
    });
    expect(querySchema('status')).toMatchObject({
      type: 'string',
      enum: expect.arrayContaining(['active', 'inactive']),
    });
    expect(querySchema('page')).toMatchObject({
      type: 'integer',
      minimum: 1,
      default: 1,
    });
    expect(querySchema('limit')).toMatchObject({
      type: 'integer',
      minimum: 1,
      maximum: 100,
      default: 20,
    });
  });

  it('should document UUID path parameters', async () => {
    const paths = await getDocumentedPaths();
    const operations = [
      paths['/api/v1/exam-types/{id}'].get,
      paths['/api/v1/admin/exam-types/{id}'].get,
      paths['/api/v1/admin/exam-types/{id}'].patch,
      paths['/api/v1/admin/exam-types/{id}/status'].patch,
    ];

    for (const operation of operations) {
      const id = operation.parameters.find(
        (item: { name: string }) => item.name === 'id',
      );
      expect(id, operation.operationId).toMatchObject({
        in: 'path',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      });
    }
  });
});
