import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { serverConfig, type ServerConfig } from './app/server.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const { port, mcpUrl } = app.get<ServerConfig>(serverConfig.KEY);
  app.enableShutdownHooks();
  await app.listen(port);
  Logger.log(`MCP server is running on ${mcpUrl}`);
}

bootstrap();
