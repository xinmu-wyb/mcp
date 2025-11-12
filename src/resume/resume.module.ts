import { Module } from '@nestjs/common';
import { ResumeService } from './resume.service';
import { EmailModule } from '../email/email.module';
import { ParserModule } from '../parser/parser.module';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [EmailModule, ParserModule, SearchModule],
  providers: [ResumeService],
  exports: [ResumeService],
})
export class ResumeModule {}
