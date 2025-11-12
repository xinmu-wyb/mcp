import { Module } from '@nestjs/common';
import { McpServerService } from './mcp-server.service';
import { ResumeModule } from '../resume/resume.module';

@Module({
  imports: [ResumeModule],
  providers: [McpServerService],
  exports: [McpServerService],
})
export class McpModule {}
