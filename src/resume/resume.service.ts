import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../email/email.service';
import { ParserService } from '../parser/parser.service';
import { CustomLoggerService } from '../common/logger/logger.service';
import { IResume, ISearchCriteria, ISearchResult } from '../common/interfaces/resume.interface';
import { SearchService } from '../search/search.service';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ResumeService {
  private resumes: Map<string, IResume> = new Map();
  private storagePath: string;

  constructor(
    private configService: ConfigService,
    private emailService: EmailService,
    private parserService: ParserService,
    private searchService: SearchService,
    private logger: CustomLoggerService,
  ) {
    this.storagePath = this.configService.get<string>('resume.storagePath') || './storage/resumes';
    this.ensureStorageDirectory();
    // 异步加载，不阻塞构造函数
    this.loadResumesFromStorage().catch((error) => {
      this.logger.error(`初始化加载简历失败: ${error.message}`, error.stack, 'ResumeService');
    });
  }

  private ensureStorageDirectory(): void {
    if (!fs.existsSync(this.storagePath)) {
      fs.mkdirSync(this.storagePath, { recursive: true });
    }
  }

  private async loadResumesFromStorage(): Promise<void> {
    try {
      if (!fs.existsSync(this.storagePath)) {
        return;
      }

      const files = fs.readdirSync(this.storagePath);
      const resumeFiles = files.filter(
        (file) => file.endsWith('.pdf') || file.endsWith('.doc') || file.endsWith('.docx'),
      );

      if (resumeFiles.length === 0) {
        this.logger.debug('存储目录中没有简历文件', 'ResumeService');
        return;
      }

      this.logger.log(`发现 ${resumeFiles.length} 个简历文件，开始加载...`, 'ResumeService');

      for (const file of resumeFiles) {
        try {
          const filePath = path.join(this.storagePath, file);
          const stats = fs.statSync(filePath);

          // 解析文件
          const rawText = await this.parserService.parseResume(filePath);
          const extractedInfo = this.parserService.extractResumeInfo(rawText);

          // 从文件名提取时间戳（如果文件名格式为 timestamp_filename）
          const fileNameMatch = file.match(/^(\d+)_(.+)$/);
          const timestamp = fileNameMatch ? parseInt(fileNameMatch[1], 10) : stats.mtime.getTime();

          // 创建简历对象
          const resume: IResume = {
            id: uuidv4(),
            ...extractedInfo,
            receivedDate: new Date(timestamp),
            fileName: file,
            filePath,
            rawText,
            metadata: {
              loadedFromStorage: true,
              fileSize: stats.size,
            },
          };

          this.resumes.set(resume.id, resume);
          this.logger.debug(`已加载简历: ${file}`, 'ResumeService');
        } catch (error) {
          this.logger.warn(`加载简历文件失败: ${file} - ${error.message}`, 'ResumeService');
        }
      }

      this.logger.log(`成功加载 ${this.resumes.size} 份简历`, 'ResumeService');
    } catch (error) {
      this.logger.error(`加载存储的简历失败: ${error.message}`, error.stack, 'ResumeService');
    }
  }

  async fetchResumesFromEmail(options?: { since?: Date; limit?: number }): Promise<IResume[]> {
    try {
      this.logger.log('开始从邮箱获取简历...', 'ResumeService');

      const messages = await this.emailService.fetchEmails({
        since: options?.since,
        limit: options?.limit,
        searchCriteria: { seen: false },
      });

      const resumes: IResume[] = [];

      for (const message of messages) {
        try {
          // 打印邮件标题
          this.logger.log(`📧 处理邮件: ${message.subject}`, 'ResumeService');

          if (!message.attachments || message.attachments.length === 0) {
            this.logger.debug(`  邮件无附件，跳过`, 'ResumeService');
            continue;
          }

          for (const attachment of message.attachments) {
            const ext = path.extname(attachment.filename).toLowerCase().slice(1);
            if (!['pdf', 'doc', 'docx'].includes(ext)) {
              this.logger.debug(
                `  附件 ${attachment.filename} 不是简历格式，跳过`,
                'ResumeService',
              );
              continue;
            }

            this.logger.log(`  📎 发现简历附件: ${attachment.filename}`, 'ResumeService');

            try {
              // 下载附件
              const filePath = await this.emailService.downloadAttachment(
                message,
                attachment,
                this.storagePath,
              );

              // 解析文件
              const rawText = await this.parserService.parseResume(filePath);

              // 提取信息
              const extractedInfo = this.parserService.extractResumeInfo(rawText);

              // 创建简历对象
              const resume: IResume = {
                id: uuidv4(),
                ...extractedInfo,
                receivedDate: message.date,
                source: message.from,
                fileName: attachment.filename,
                filePath,
                rawText,
                metadata: {
                  subject: message.subject,
                  emailUid: message.uid,
                },
              };

              this.resumes.set(resume.id, resume);
              resumes.push(resume);

              // 标记邮件为已读
              await this.emailService.markAsRead(message.uid);

              this.logger.log(`成功处理简历: ${attachment.filename}`, 'ResumeService');
            } catch (error) {
              this.logger.warn(
                `处理附件失败: ${attachment.filename} - ${error.message}`,
                'ResumeService',
              );
            }
          }
        } catch (error) {
          this.logger.warn(`处理邮件失败: ${message.subject} - ${error.message}`, 'ResumeService');
        }
      }

      this.logger.log(`成功获取 ${resumes.length} 份简历`, 'ResumeService');
      return resumes;
    } catch (error) {
      this.logger.error(`从邮箱获取简历失败: ${error.message}`, error.stack, 'ResumeService');
      throw error;
    }
  }

  async searchResumes(criteria: ISearchCriteria): Promise<ISearchResult> {
    try {
      const allResumes = Array.from(this.resumes.values());
      const results = await this.searchService.search(allResumes, criteria);

      return {
        resumes: results.resumes,
        total: results.total,
        limit: criteria.limit || this.configService.get<number>('search.defaultLimit') || 50,
        offset: criteria.offset || 0,
      };
    } catch (error) {
      this.logger.error(`搜索简历失败: ${error.message}`, error.stack, 'ResumeService');
      throw error;
    }
  }

  async getResumeById(id: string): Promise<IResume | null> {
    return this.resumes.get(id) || null;
  }

  async getAllResumes(): Promise<IResume[]> {
    return Array.from(this.resumes.values());
  }

  async deleteResume(id: string): Promise<boolean> {
    const resume = this.resumes.get(id);
    if (!resume) {
      return false;
    }

    // 删除文件
    if (resume.filePath && fs.existsSync(resume.filePath)) {
      try {
        fs.unlinkSync(resume.filePath);
      } catch (error) {
        this.logger.warn(`删除文件失败: ${resume.filePath}`, 'ResumeService');
      }
    }

    this.resumes.delete(id);
    this.logger.log(`已删除简历: ${id}`, 'ResumeService');
    return true;
  }

  async getStatistics(): Promise<{
    total: number;
    byPosition: Record<string, number>;
    byExperience: Record<string, number>;
    byEducation: Record<string, number>;
    byUniversity: Record<string, number>;
    byMajor: Record<string, number>;
  }> {
    const allResumes = Array.from(this.resumes.values());

    const stats = {
      total: allResumes.length,
      byPosition: {} as Record<string, number>,
      byExperience: {} as Record<string, number>,
      byEducation: {} as Record<string, number>,
      byUniversity: {} as Record<string, number>,
      byMajor: {} as Record<string, number>,
    };

    for (const resume of allResumes) {
      // 按职位统计
      if (resume.position) {
        stats.byPosition[resume.position] = (stats.byPosition[resume.position] || 0) + 1;
      }

      // 按经验统计
      if (resume.yearsOfExperience !== undefined) {
        const expRange = this.getExperienceRange(resume.yearsOfExperience);
        stats.byExperience[expRange] = (stats.byExperience[expRange] || 0) + 1;
      }

      // 按教育背景统计
      if (resume.education) {
        stats.byEducation[resume.education] = (stats.byEducation[resume.education] || 0) + 1;
      }

      // 按毕业院校统计
      if (resume.university) {
        stats.byUniversity[resume.university] = (stats.byUniversity[resume.university] || 0) + 1;
      }

      // 按专业统计
      if (resume.major) {
        stats.byMajor[resume.major] = (stats.byMajor[resume.major] || 0) + 1;
      }
    }

    return stats;
  }

  private getExperienceRange(years: number): string {
    if (years < 1) return '0-1年';
    if (years < 3) return '1-3年';
    if (years < 5) return '3-5年';
    if (years < 10) return '5-10年';
    return '10年以上';
  }
}
