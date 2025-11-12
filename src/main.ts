import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CustomLoggerService } from './common/logger/logger.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false, // 使用自定义日志
  });

  const logger = app.get(CustomLoggerService);
  logger.log('简历筛选 MCP 服务器启动中...', 'Bootstrap');

  // 处理未捕获的错误，防止进程崩溃
  process.on('uncaughtException', (error) => {
    logger.error(`未捕获的异常: ${error.message}`, error.stack, 'Bootstrap');
    // 不立即退出，允许服务器继续运行
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error(`未处理的Promise拒绝: ${reason}`, undefined, 'Bootstrap');
    // 不立即退出，允许服务器继续运行
  });

  // MCP服务器会在McpServerService的onModuleInit中自动启动
  // 这里只需要保持应用运行
  process.on('SIGINT', async () => {
    logger.log('正在关闭服务器...', 'Bootstrap');
    await app.close();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.log('正在关闭服务器...', 'Bootstrap');
    await app.close();
    process.exit(0);
  });
}

bootstrap().catch((error) => {
  console.error('启动失败:', error);
  process.exit(1);
});
