import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { IEmailMessage, IEmailAttachment } from '../common/interfaces/resume.interface';
import { CustomLoggerService } from '../common/logger/logger.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private client: ImapFlow;
  private isConnected = false;

  constructor(
    private configService: ConfigService,
    private logger: CustomLoggerService,
  ) {}

  async onModuleInit() {
    // 延迟连接，避免启动时立即连接导致的安全检查
    setTimeout(async () => {
      try {
        await this.connect();
      } catch (error) {
        this.logger.warn('邮件服务连接失败，将在需要时重试', 'EmailService');
      }
    }, 2000);
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  private async connect(retryCount = 0): Promise<void> {
    const maxRetries = 2; // 最多重试2次
    try {
      const imapConfig = this.configService.get('email.imap');
      const mailbox = this.configService.get<string>('email.mailbox') || 'INBOX';

      if (!imapConfig?.auth?.user || !imapConfig?.auth?.pass) {
        this.logger.warn('邮件服务器配置不完整，跳过连接', 'EmailService');
        return;
      }

      this.logger.debug(
        `尝试连接邮件服务器... (${retryCount > 0 ? `重试 ${retryCount}/${maxRetries}` : '首次连接'})`,
        'EmailService',
      );

      this.client = new ImapFlow({
        host: imapConfig.host,
        port: imapConfig.port,
        secure: imapConfig.secure,
        auth: {
          user: imapConfig.auth.user,
          pass: imapConfig.auth.pass,
        },
        logger: false, // 禁用 imapflow 的默认日志
      });

      // 添加错误事件监听器，防止未处理的错误导致进程崩溃
      this.client.on('error', (error: Error) => {
        this.logger.warn(`IMAP连接错误: ${error.message}`, 'EmailService');
        this.isConnected = false;
      });

      this.client.on('close', () => {
        this.logger.debug('IMAP连接已关闭', 'EmailService');
        this.isConnected = false;
      });

      await this.client.connect();
      await this.client.mailboxOpen(mailbox);
      this.isConnected = true;
      this.logger.log('成功连接到邮件服务器', 'EmailService');
    } catch (error) {
      // 如果是超时错误且未达到最大重试次数，则重试
      if (
        (error.message?.includes('timeout') || error.message?.includes('timed out')) &&
        retryCount < maxRetries
      ) {
        const delay = (retryCount + 1) * 5000; // 递增延迟：5秒、10秒
        this.logger.warn(
          `连接超时，${delay / 1000}秒后重试 (${retryCount + 1}/${maxRetries})`,
          'EmailService',
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.connect(retryCount + 1);
      }

      this.logger.error(`连接邮件服务器失败: ${error.message}`, error.stack, 'EmailService');
      // 不抛出错误，允许服务器继续运行
      this.isConnected = false;
    }
  }

  private async disconnect(): Promise<void> {
    if (this.client) {
      try {
        // 移除错误监听器，避免在关闭时触发错误
        this.client.removeAllListeners('error');
        this.client.removeAllListeners('close');

        // 检查连接是否仍然有效
        if (this.isConnected && this.client.authenticated) {
          await this.client.logout();
        }
        this.isConnected = false;
        this.logger.log('已断开邮件服务器连接', 'EmailService');
      } catch (error) {
        // EPIPE 错误（连接已被关闭）是正常的，不需要记录为错误
        if (error.code === 'EPIPE' || error.message?.includes('ended by the other party')) {
          this.logger.debug('连接已被服务器关闭', 'EmailService');
        } else {
          this.logger.warn(`断开连接时出现警告: ${error.message}`, 'EmailService');
        }
        this.isConnected = false;
      }
    }
  }

  private async ensureConnection(): Promise<void> {
    if (!this.isConnected || !this.client || !this.client.authenticated) {
      await this.connect();
    }
  }

  async fetchEmails(options: {
    since?: Date;
    limit?: number;
    searchCriteria?: any;
  }): Promise<IEmailMessage[]> {
    await this.ensureConnection();

    try {
      // 构建搜索条件
      const searchQuery: any = options.searchCriteria || { seen: false };
      if (options.since) {
        searchQuery.since = options.since;
      }

      // 搜索邮件，获取 UID 列表
      const searchResult = await this.client.search(searchQuery);
      const uids = Array.isArray(searchResult) ? searchResult : [];

      // 如果指定了 limit，则限制数量；否则获取全部邮件
      const uidsToFetch = options.limit ? uids.slice(0, options.limit) : uids;

      this.logger.log(
        `找到 ${uids.length} 封邮件，将获取 ${uidsToFetch.length} 封${options.limit ? ` (限制: ${options.limit})` : ' (全部)'}`,
        'EmailService',
      );

      const messages: IEmailMessage[] = [];

      // 获取每封邮件的详细信息
      for (const uid of uidsToFetch) {
        try {
          const message = await this.client.fetchOne(uid, {
            envelope: true,
            bodyStructure: true,
            source: true,
          });

          // 检查消息是否存在
          if (!message) {
            this.logger.warn(`邮件不存在 (UID: ${uid})`, 'EmailService');
            continue;
          }

          const parsedMessage = await this.parseMessage(message, uid);
          if (parsedMessage) {
            messages.push(parsedMessage);
          }
        } catch (error) {
          this.logger.warn(`获取或解析邮件失败 (UID: ${uid}): ${error.message}`, 'EmailService');
        }
      }

      return messages;
    } catch (error) {
      this.logger.error(`获取邮件失败: ${error.message}`, error.stack, 'EmailService');
      throw error;
    }
  }

  private async parseMessage(result: any, uid: number): Promise<IEmailMessage | null> {
    try {
      // 检查 result 是否存在
      if (!result) {
        this.logger.warn(`邮件数据为空 (UID: ${uid})`, 'EmailService');
        return null;
      }

      const envelope = result.envelope;
      const bodyStructure = result.bodyStructure;
      const source = result.source;

      // 检查 envelope 是否存在
      if (!envelope) {
        this.logger.warn(`邮件信封数据缺失 (UID: ${uid})`, 'EmailService');
        return null;
      }

      // 从 envelope 获取基本信息
      const subject = Array.isArray(envelope?.subject)
        ? envelope.subject.map((s: any) => (typeof s === 'string' ? s : s.text || '')).join(' ')
        : envelope?.subject || '';
      const fromAddress = envelope?.from?.[0];
      const from = fromAddress?.address || fromAddress?.name || '';
      const date = envelope?.date || new Date();

      // 打印邮件标题
      this.logger.log(`📧 邮件标题: ${subject}`, 'EmailService');

      // 解析邮件正文和附件
      const attachments: IEmailAttachment[] = [];
      let body: string | undefined;

      if (source) {
        // 解析邮件源数据
        const parsed = await simpleParser(source);

        // 获取正文
        if (parsed.text) {
          body = parsed.text;
        } else if (parsed.html) {
          body = parsed.html;
        }

        // 获取附件
        if (parsed.attachments && parsed.attachments.length > 0) {
          for (const attachment of parsed.attachments) {
            attachments.push({
              filename: attachment.filename || `attachment_${Date.now()}`,
              contentType: attachment.contentType || 'application/octet-stream',
              size: attachment.size || 0,
              content: attachment.content as Buffer,
            });
          }
        }
      } else if (bodyStructure) {
        // 如果没有 source，尝试从 bodyStructure 解析
        // 这是一个简化的实现，可能需要更复杂的递归解析
        this.logger.debug('邮件源数据不可用，尝试从 bodyStructure 解析', 'EmailService');
      }

      return {
        uid,
        subject,
        from,
        date,
        attachments: attachments.length > 0 ? attachments : undefined,
        body,
      };
    } catch (error) {
      this.logger.error(`解析邮件消息失败: ${error.message}`, error.stack, 'EmailService');
      return null;
    }
  }

  async downloadAttachment(
    message: IEmailMessage,
    attachment: IEmailAttachment,
    storagePath: string,
  ): Promise<string> {
    try {
      if (!fs.existsSync(storagePath)) {
        fs.mkdirSync(storagePath, { recursive: true });
      }

      const fileName = `${Date.now()}_${attachment.filename}`;
      const filePath = path.join(storagePath, fileName);

      fs.writeFileSync(filePath, attachment.content);
      this.logger.debug(`附件已保存: ${filePath}`, 'EmailService');

      return filePath;
    } catch (error) {
      this.logger.error(`保存附件失败: ${error.message}`, error.stack, 'EmailService');
      throw error;
    }
  }

  async markAsRead(uid: number): Promise<void> {
    await this.ensureConnection();
    try {
      await this.client.messageFlagsAdd({ uid }, ['\\Seen'], { uid: true });
    } catch (error) {
      this.logger.error(`标记邮件为已读失败: ${error.message}`, error.stack, 'EmailService');
    }
  }
}
