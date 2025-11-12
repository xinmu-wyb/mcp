import { Injectable, Logger, LoggerService as NestLoggerService } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class CustomLoggerService implements NestLoggerService {
  private readonly logger: NestLoggerService;
  private logFilePath: string;
  private logDirectory: string;

  constructor(private configService: ConfigService) {
    this.logger = new Logger('ResumeServer');
    this.initializeLogFile();
  }

  private initializeLogFile() {
    const logFileEnabled = this.configService.get<boolean>('logging.file.enabled');
    if (logFileEnabled) {
      this.logDirectory = this.configService.get<string>('logging.file.path') || './logs';
      if (!fs.existsSync(this.logDirectory)) {
        fs.mkdirSync(this.logDirectory, { recursive: true });
      }
      const date = new Date().toISOString().split('T')[0];
      this.logFilePath = path.join(this.logDirectory, `app-${date}.log`);
    }
  }

  private writeToFile(level: string, message: string, context?: string, trace?: string) {
    if (!this.logFilePath) return;

    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level}]${context ? ` [${context}]` : ''} ${message}${trace ? `\n${trace}` : ''}\n`;

    try {
      fs.appendFileSync(this.logFilePath, logEntry, 'utf8');
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
  }

  log(message: string, context?: string) {
    this.logger.log(message, context);
    this.writeToFile('LOG', message, context);
  }

  error(message: string, trace?: string, context?: string) {
    this.logger.error(message, trace, context);
    this.writeToFile('ERROR', message, context, trace);
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, context);
    this.writeToFile('WARN', message, context);
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, context);
    this.writeToFile('DEBUG', message, context);
  }

  verbose(message: string, context?: string) {
    this.logger.verbose(message, context);
    this.writeToFile('VERBOSE', message, context);
  }
}
