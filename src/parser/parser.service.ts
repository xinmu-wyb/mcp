import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';
import { CustomLoggerService } from '../common/logger/logger.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class ParserService {
  private readonly supportedFormats: string[];
  private readonly maxFileSize: number;

  constructor(
    private configService: ConfigService,
    private logger: CustomLoggerService,
  ) {
    this.supportedFormats = this.configService.get<string[]>('resume.supportedFormats') || [
      'pdf',
      'doc',
      'docx',
    ];
    this.maxFileSize = this.configService.get<number>('resume.maxFileSize') || 10 * 1024 * 1024;
  }

  async parseResume(filePath: string): Promise<string> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`文件不存在: ${filePath}`);
      }

      const stats = fs.statSync(filePath);
      if (stats.size > this.maxFileSize) {
        throw new Error(`文件大小超过限制: ${stats.size} bytes`);
      }

      const ext = path.extname(filePath).toLowerCase().slice(1);
      if (!this.supportedFormats.includes(ext)) {
        throw new Error(`不支持的文件格式: ${ext}`);
      }

      let text = '';

      switch (ext) {
        case 'pdf':
          text = await this.parsePDF(filePath);
          break;
        case 'doc':
        case 'docx':
          text = await this.parseWord(filePath);
          break;
        default:
          throw new Error(`未实现的解析器: ${ext}`);
      }

      this.logger.debug(`成功解析文件: ${filePath} (${text.length} 字符)`, 'ParserService');
      return text;
    } catch (error) {
      this.logger.error(`解析简历文件失败: ${error.message}`, error.stack, 'ParserService');
      throw error;
    }
  }

  private async parsePDF(filePath: string): Promise<string> {
    try {
      const dataBuffer = fs.readFileSync(filePath);
      const data = await pdfParse(dataBuffer);
      return data.text;
    } catch (error) {
      throw new Error(`PDF解析失败: ${error.message}`);
    }
  }

  private async parseWord(filePath: string): Promise<string> {
    try {
      const result = await mammoth.extractRawText({ path: filePath });
      return result.value;
    } catch (error) {
      throw new Error(`Word文档解析失败: ${error.message}`);
    }
  }

  extractResumeInfo(text: string): {
    name?: string;
    email?: string;
    phone?: string;
    position?: string;
    yearsOfExperience?: number;
    skills?: string[];
    education?: string;
    university?: string;
    major?: string;
    summary?: string;
  } {
    const info: any = {};

    // 提取邮箱 - 改进正则，更准确
    const emailPatterns = [
      /(?:邮箱|Email|E-mail|邮件|联系方式)[：:\s]*([\w\.-]+@[\w\.-]+\.\w+)/i,
      /([a-zA-Z0-9][a-zA-Z0-9._-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,})/,
    ];
    for (const pattern of emailPatterns) {
      const match = text.match(pattern);
      if (match) {
        const email = match[1] || match[0];
        if (email && email.length > 5 && email.includes('@')) {
          info.email = email.trim();
          this.logger.debug(`提取邮箱: ${info.email}`, 'ParserService');
          break;
        }
      }
    }

    // 提取电话 - 支持多种格式
    const phonePatterns = [
      /(?:电话|手机|Tel|Phone|联系方式|联系电话)[：:\s]*([\+]?86[\s-]?)?1[3-9]\d{9}/i,
      /([\+]?86[\s-]?)?1[3-9]\d{9}/, // 11位手机号
      /(\d{3,4}[-.\s]?\d{7,8})/, // 固定电话
      /(\d{3,4}[-.\s]?\d{3,4}[-.\s]?\d{4})/, // 分机号
    ];
    for (const pattern of phonePatterns) {
      const match = text.match(pattern);
      if (match) {
        const phone = (match[1] || match[0]).replace(/[\s-]/g, '');
        // 验证：手机号11位，固定电话7-11位
        if (phone.length >= 7 && phone.length <= 15) {
          info.phone = phone;
          this.logger.debug(`提取电话: ${info.phone}`, 'ParserService');
          break;
        }
      }
    }

    // 提取姓名 - 优先匹配"姓名："标签，确保准确性
    // 1. 最优先：带"姓名"标签的格式（最准确）
    const nameLabelPatterns = [
      // 中文格式：姓名：张三、姓名: 张三、姓名 张三、姓      名：张三（支持中间有空格）
      /(?:姓\s*名|名字)[：:\s]+([\u4e00-\u9fa5]{2,4})/i,
      // 英文格式：Name: John Smith、Name John Smith
      /(?:Name|Full\s*Name)[：:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/i,
    ];

    for (const pattern of nameLabelPatterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        const name = match[1].trim();
        // 验证：中文2-4字，英文至少2个单词
        if (
          name.length >= 2 &&
          name.length <= 20 &&
          !name.match(/^(个人|简历|Resume|姓名|名字|Name|电话|邮箱|地址|教育|工作|经验|技能|项目)/i)
        ) {
          info.name = name;
          this.logger.debug(`从标签提取姓名: ${info.name}`, 'ParserService');
          break;
        }
      }
    }

    // 2. 如果还没找到，尝试文档开头（前10行）的姓名，但要严格排除字段名
    if (!info.name) {
      const allLines = text.split(/\r?\n/);
      // 跳过空行，找到第一个非空行
      let firstNonEmptyLine = '';
      for (let i = 0; i < Math.min(10, allLines.length); i++) {
        const line = allLines[i].trim();
        if (line.length > 0) {
          firstNonEmptyLine = line;
          break;
        }
      }

      // 如果找到了非空行，检查它是否是字段名
      if (firstNonEmptyLine) {
        // 检查是否是常见的简历字段（带冒号或不带冒号）
        const fieldPatterns = [
          /^(企业名称|公司名称|工作单位|单位名称|就职公司|公司|企业)[：:]?/i,
          /^(专业技能|技能|技术技能|核心技能|专业能力|能力)[：:]?$/i,
          /^(工作经历|工作履历|工作历史|职业经历|工作)[：:]?/i,
          /^(教育背景|教育经历|学历|教育)[：:]?/i,
          /^(项目经历|项目经验|项目)[：:]?/i,
          /^(个人简介|个人介绍|简介|介绍)[：:]?/i,
          /^(联系方式|联系|Contact)[：:]?/i,
          /^(基本信息|信息|Information)[：:]?/i,
          /^(实习经历|实习|Internship)[：:]?/i,
          /^(获奖情况|获奖|荣誉|Awards)[：:]?/i,
          /^(参与项目|项目)[：:]?/i,
          /^(工作时间|时间)[：:]?/i,
          /^(岗位|职位|Position)[：:]?/i,
        ];

        let isFieldName = false;
        for (const pattern of fieldPatterns) {
          if (pattern.test(firstNonEmptyLine)) {
            isFieldName = true;
            this.logger.debug(
              `检测到字段名: ${firstNonEmptyLine}，跳过从开头提取姓名`,
              'ParserService',
            );
            break;
          }
        }

        // 如果不是字段名，尝试提取姓名
        if (!isFieldName) {
          // 检查这一行是否包含冒号，如果包含，可能是"姓名：XXX"格式
          if (firstNonEmptyLine.includes('：') || firstNonEmptyLine.includes(':')) {
            // 已经通过上面的字段名检查，可能是其他格式，跳过
            this.logger.debug(
              `第一行包含冒号但不是已知字段名: ${firstNonEmptyLine}，跳过`,
              'ParserService',
            );
          } else {
            // 不包含冒号，可能是纯姓名
            // 中文姓名：2-4字
            const chineseNameMatch = firstNonEmptyLine.match(/^([\u4e00-\u9fa5]{2,4})/);
            if (chineseNameMatch && chineseNameMatch[1]) {
              const candidate = chineseNameMatch[1].trim();
              const excludeWords = [
                '个人',
                '简历',
                '姓名',
                '名字',
                '电话',
                '手机',
                '邮箱',
                '邮件',
                '地址',
                '教育',
                '工作',
                '经验',
                '技能',
                '项目',
                '经历',
                '背景',
                '简介',
                '介绍',
                '企业',
                '公司',
                '单位',
                '专业',
                '技术',
                '能力',
                'Resume',
                'Name',
                'Phone',
                'Email',
                'Address',
                'Education',
                'Work',
                'Experience',
                'Skills',
                'Company',
                'Enterprise',
              ];
              if (
                !excludeWords.includes(candidate) &&
                candidate.length >= 2 &&
                candidate.length <= 4
              ) {
                info.name = candidate;
                this.logger.debug(`从文档开头提取姓名: ${info.name}`, 'ParserService');
              }
            }

            // 英文姓名：首字母大写的两个单词
            if (!info.name) {
              const englishNameMatch = firstNonEmptyLine.match(/^([A-Z][a-z]+\s+[A-Z][a-z]+)/);
              if (englishNameMatch && englishNameMatch[1]) {
                const candidate = englishNameMatch[1].trim();
                // 排除常见的非姓名开头
                if (
                  !candidate.match(
                    /^(Personal|Resume|Curriculum|Vitae|Contact|Phone|Email|Address|Education|Work|Experience|Skills|Projects|Company|Enterprise)/i,
                  )
                ) {
                  info.name = candidate;
                  this.logger.debug(`从文档开头提取英文姓名: ${info.name}`, 'ParserService');
                }
              }
            }
          }
        }
      }
    }

    // 3. 如果找到邮箱，尝试在邮箱附近查找姓名
    if (!info.name && info.email) {
      const emailIndex = text.indexOf(info.email);
      if (emailIndex >= 0) {
        // 在邮箱前后200字符范围内查找
        const start = Math.max(0, emailIndex - 200);
        const end = Math.min(text.length, emailIndex + 200);
        const context = text.substring(start, end);

        // 查找邮箱前后的2-4字中文（可能是姓名）
        const emailPos = context.indexOf(info.email);
        const beforeEmail = context.substring(0, emailPos);
        const afterEmail = context.substring(emailPos + info.email.length);

        // 先尝试邮箱前的内容
        let nameMatch = beforeEmail.match(/([\u4e00-\u9fa5]{2,4})[\s\n]*$/);
        // 如果邮箱前没找到，尝试邮箱后的内容
        if (!nameMatch) {
          nameMatch = afterEmail.match(/^[\s\n]*([\u4e00-\u9fa5]{2,4})/);
        }

        if (nameMatch && nameMatch[1]) {
          const candidate = nameMatch[1].trim();
          const excludeWords = [
            '个人',
            '简历',
            '姓名',
            '名字',
            '电话',
            '手机',
            '邮箱',
            '邮件',
            '地址',
            '教育',
            '工作',
            '经验',
            '技能',
            '项目',
            '经历',
            '背景',
            '简介',
            '介绍',
            '企业',
            '公司',
            '单位',
            '专业',
            '技术',
            '能力',
            '求职',
            '意向',
            '出生',
            '民族',
            '籍贯',
          ];
          if (!excludeWords.includes(candidate) && candidate.length >= 2 && candidate.length <= 4) {
            info.name = candidate;
            this.logger.debug(`从邮箱附近提取姓名: ${info.name}`, 'ParserService');
          }
        }
      }
    }

    // 4. 最后尝试：从"个人简历"或"Resume"后面提取
    if (!info.name) {
      const resumeHeaderPattern =
        /(?:个人简历|简历|Resume|Curriculum\s+Vitae)[：:\s]*([\u4e00-\u9fa5]{2,4}|[A-Z][a-z]+\s+[A-Z][a-z]+)/i;
      const resumeMatch = text.match(resumeHeaderPattern);
      if (resumeMatch && resumeMatch[1]) {
        const candidate = resumeMatch[1].trim();
        if (candidate.length >= 2 && candidate.length <= 20) {
          info.name = candidate;
          this.logger.debug(`从简历标题后提取姓名: ${info.name}`, 'ParserService');
        }
      }
    }

    // 记录未找到的信息
    if (!info.name) {
      this.logger.debug('未找到姓名信息', 'ParserService');
    }
    if (!info.email) {
      this.logger.debug('未找到邮箱信息', 'ParserService');
    }
    if (!info.phone) {
      this.logger.debug('未找到电话信息', 'ParserService');
    }

    // 提取职位关键词
    const positionKeywords = [
      '工程师',
      '开发',
      '程序员',
      '架构师',
      '经理',
      '主管',
      '总监',
      'Engineer',
      'Developer',
      'Manager',
      'Architect',
    ];
    for (const keyword of positionKeywords) {
      const regex = new RegExp(
        `(?:应聘|求职|申请|期望职位)[：:]*\\s*[\\w\\s]*${keyword}[\\w\\s]*`,
        'i',
      );
      const match = text.match(regex);
      if (match) {
        info.position = match[0].replace(/[：:]/g, '').trim();
        break;
      }
    }

    // 提取工作年限 - 支持多种格式
    // 匹配格式：3年、3年+、3-5年、3年以上、3年工作经验、工作3年、3 years、3 years of experience 等
    const experiencePatterns = [
      /(\d+)[\s]*[-~至到][\s]*(\d+)[\s]*年/, // 3-5年，取平均值
      /(\d+)[\s]*年[以上\+]/, // 3年以上、3年+
      /(\d+)[\s]*年[\s]*(?:以上|\+|多)/, // 3年以上、3年+
      /(?:工作|经验|从业)[\s]*(\d+)[\s]*年/, // 工作3年、经验3年
      /(\d+)[\s]*年[\s]*(?:工作|经验|开发|开发经验)/, // 3年工作经验、3年开发经验
      /(\d+)[\s]*年/, // 简单的3年
      /(\d+)[\s]*years?[\s]*(?:of)?[\s]*(?:experience|exp)/i, // 3 years of experience
      /(?:with|have)[\s]*(\d+)[\s]*years?[\s]*(?:of)?[\s]*(?:experience|exp)/i, // with 3 years experience
    ];

    for (const pattern of experiencePatterns) {
      const match = text.match(pattern);
      if (match) {
        if (match[1] && match[2]) {
          // 范围格式，如 3-5年，取平均值
          const min = parseInt(match[1], 10);
          const max = parseInt(match[2], 10);
          if (!isNaN(min) && !isNaN(max) && min > 0 && max > 0 && max < 50) {
            info.yearsOfExperience = Math.round((min + max) / 2);
            this.logger.debug(
              `提取工作年限: ${min}-${max}年 (平均值: ${info.yearsOfExperience})`,
              'ParserService',
            );
            break;
          }
        } else {
          // 单个数字格式
          const years = parseInt(match[1] || match[2] || match[3], 10);
          if (!isNaN(years) && years > 0 && years < 50) {
            // 合理范围：1-50年
            info.yearsOfExperience = years;
            this.logger.debug(`提取工作年限: ${years}年`, 'ParserService');
            break;
          }
        }
      }
    }

    if (!info.yearsOfExperience) {
      this.logger.debug('未找到工作年限信息', 'ParserService');
    }

    // 提取技能关键词
    const skillKeywords = [
      'Java',
      'Python',
      'JavaScript',
      'TypeScript',
      'React',
      'Vue',
      'Angular',
      'Node.js',
      'Spring',
      'Docker',
      'Kubernetes',
      'MySQL',
      'PostgreSQL',
      'MongoDB',
      'Redis',
      'Git',
      'Linux',
    ];
    const foundSkills: string[] = [];
    for (const skill of skillKeywords) {
      if (text.includes(skill)) {
        foundSkills.push(skill);
      }
    }
    if (foundSkills.length > 0) {
      info.skills = foundSkills;
    }

    // 提取教育背景信息（学历、毕业院校、专业）
    // 1. 提取学历
    const educationLevelPatterns = [
      /(?:学历|教育背景|Education)[：:\s]*([\u4e00-\u9fa5]*(?:专科|本科|学士|硕士|研究生|博士|博士后))/i,
      /([\u4e00-\u9fa5]*(?:专科|本科|学士|硕士|研究生|博士|博士后))/,
      /(?:Bachelor|Master|PhD|Doctor)[\s]*(?:Degree|of)?[\s]*(?:in)?/i,
    ];
    for (const pattern of educationLevelPatterns) {
      const match = text.match(pattern);
      if (match) {
        const edu = match[1] || match[0];
        if (edu && edu.length <= 10) {
          info.education = edu.trim();
          this.logger.debug(`提取学历: ${info.education}`, 'ParserService');
          break;
        }
      }
    }

    // 2. 提取毕业院校
    const universityPatterns = [
      // 带标签格式：毕业院校：清华大学、学校：北京大学
      /(?:毕业院校|毕业学校|学校|院校|University|College|School)[：:\s]*([\u4e00-\u9fa5]+(?:大学|学院|科技大学|理工大学|师范大学|财经大学|医科大学|农业大学|工业大学|交通大学|航空航天大学|外国语大学|政法大学|传媒大学|艺术学院|职业技术学院|专科学校|高等专科学校))/i,
      // 直接匹配大学名称
      /([\u4e00-\u9fa5]+(?:大学|学院|科技大学|理工大学|师范大学|财经大学|医科大学|农业大学|工业大学|交通大学|航空航天大学|外国语大学|政法大学|传媒大学|艺术学院|职业技术学院|专科学校|高等专科学校))/,
      // 英文格式
      /(?:University|College|School)[\s]*of[\s]*([A-Z][a-zA-Z\s]+)/i,
      /([A-Z][a-zA-Z\s]+(?:University|College|Institute|School))/i,
    ];
    for (const pattern of universityPatterns) {
      const match = text.match(pattern);
      if (match) {
        const uni = (match[1] || match[0]).trim();
        // 排除一些常见误匹配
        if (
          uni.length >= 2 &&
          uni.length <= 30 &&
          !uni.match(/^(教育|学历|毕业|学校|院校|University|College|School)/i)
        ) {
          info.university = uni;
          this.logger.debug(`提取毕业院校: ${info.university}`, 'ParserService');
          break;
        }
      }
    }

    // 3. 提取专业
    const majorPatterns = [
      // 带标签格式：专业：计算机科学与技术、Major: Computer Science
      /(?:专业|所学专业|Major|专业方向)[：:\s]*([\u4e00-\u9fa5]+(?:学|工程|技术|管理|科学|艺术|设计|医学|法学|经济学|文学|理学|工学|农学|教育学|历史学|哲学|管理学|军事学))/i,
      // 在学历和学校之间的专业信息
      /(?:学历|Education)[：:\s]*[\u4e00-\u9fa5]*(?:大学|学院)[\s]*([\u4e00-\u9fa5]+(?:学|工程|技术|管理|科学|艺术|设计|医学|法学|经济学|文学|理学|工学|农学|教育学|历史学|哲学|管理学|军事学))/i,
      // 英文格式
      /(?:Major|Majoring|Specialty)[\s]*in[\s]*([A-Z][a-zA-Z\s]+)/i,
      /(?:Bachelor|Master|PhD)[\s]*(?:of|in)[\s]*([A-Z][a-zA-Z\s]+)/i,
    ];
    for (const pattern of majorPatterns) {
      const match = text.match(pattern);
      if (match) {
        const major = (match[1] || match[0]).trim();
        // 排除一些常见误匹配
        if (
          major.length >= 2 &&
          major.length <= 30 &&
          !major.match(/^(专业|Major|学历|教育|毕业|学校)/i)
        ) {
          info.major = major;
          this.logger.debug(`提取专业: ${info.major}`, 'ParserService');
          break;
        }
      }
    }

    // 记录未找到的信息
    if (!info.education) {
      this.logger.debug('未找到学历信息', 'ParserService');
    }
    if (!info.university) {
      this.logger.debug('未找到毕业院校信息', 'ParserService');
    }
    if (!info.major) {
      this.logger.debug('未找到专业信息', 'ParserService');
    }

    // 提取摘要（前200字符）
    const summaryMatch = text.match(/^.{0,200}/s);
    if (summaryMatch) {
      info.summary = summaryMatch[0].trim();
    }

    return info;
  }
}
