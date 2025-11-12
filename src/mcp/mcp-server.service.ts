import { Injectable, OnModuleInit } from '@nestjs/common';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ResumeService } from '../resume/resume.service';
import { CustomLoggerService } from '../common/logger/logger.service';
import { SearchResumeDto } from '../common/dto/resume.dto';
import * as fs from 'fs';

@Injectable()
export class McpServerService implements OnModuleInit {
  private server: Server;

  constructor(
    private resumeService: ResumeService,
    private logger: CustomLoggerService,
  ) {
    this.server = new Server(
      {
        name: 'resume-filter-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {},
        },
      },
    );
  }

  async onModuleInit() {
    await this.setupServer();
    await this.start();
  }

  private async setupServer() {
    // 注册工具列表处理器
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'fetch_resumes_from_email',
          description: '从邮箱中获取新的简历。可以指定时间范围和数量限制。',
          inputSchema: {
            type: 'object',
            properties: {
              since: {
                type: 'string',
                description: '获取此日期之后的邮件（ISO 8601格式，例如：2024-01-01T00:00:00Z）',
              },
              limit: {
                type: 'number',
                description: '最多获取的邮件数量，默认50',
                default: 50,
              },
            },
          },
        },
        {
          name: 'search_resumes',
          description: '根据关键词、职位、技能、经验等条件搜索和排序简历。',
          inputSchema: {
            type: 'object',
            properties: {
              keyword: {
                type: 'string',
                description: '搜索关键词，会在姓名、职位、摘要、技能中搜索',
              },
              position: {
                type: 'string',
                description: '职位名称，例如：前端工程师、Java开发',
              },
              skills: {
                type: 'array',
                items: { type: 'string' },
                description: '所需技能列表，例如：["Java", "Spring", "MySQL"]',
              },
              minYearsOfExperience: {
                type: 'number',
                description: '最低工作年限',
              },
              maxYearsOfExperience: {
                type: 'number',
                description: '最高工作年限',
              },
              education: {
                type: 'string',
                description: '教育背景，例如：本科、硕士',
              },
              sortBy: {
                type: 'string',
                enum: ['relevance', 'date', 'experience', 'name'],
                description:
                  '排序方式：relevance(相关性)、date(日期)、experience(经验)、name(姓名)',
                default: 'relevance',
              },
              sortOrder: {
                type: 'string',
                enum: ['asc', 'desc'],
                description: '排序顺序：asc(升序)、desc(降序)',
                default: 'desc',
              },
              limit: {
                type: 'number',
                description: '返回结果数量限制，默认50',
                default: 50,
              },
              offset: {
                type: 'number',
                description: '分页偏移量，默认0',
                default: 0,
              },
            },
          },
        },
        {
          name: 'get_resume_by_id',
          description: '根据ID获取单个简历的详细信息。',
          inputSchema: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: '简历ID',
              },
            },
            required: ['id'],
          },
        },
        {
          name: 'get_all_resumes',
          description: '获取所有简历的列表。',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'delete_resume',
          description: '根据ID删除简历及其文件。',
          inputSchema: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: '要删除的简历ID',
              },
            },
            required: ['id'],
          },
        },
        {
          name: 'get_statistics',
          description: '获取简历统计信息，包括总数、按职位分布、按经验分布、按教育背景分布。',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
      ],
    }));

    // 注册工具调用处理器
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'fetch_resumes_from_email': {
            const since = args.since ? new Date(args.since as string) : undefined;
            const limit = args.limit as number | undefined;
            const resumes = await this.resumeService.fetchResumesFromEmail({ since, limit });
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      success: true,
                      count: resumes.length,
                      resumes: resumes.map((r) => ({
                        id: r.id,
                        name: r.name,
                        position: r.position,
                        email: r.email,
                        yearsOfExperience: r.yearsOfExperience,
                        skills: r.skills,
                        receivedDate: r.receivedDate?.toISOString(),
                        fileName: r.fileName,
                        filePath: r.filePath,
                        downloadUri: r.filePath ? `resume://download/${r.id}` : undefined,
                      })),
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          case 'search_resumes': {
            const searchDto: SearchResumeDto = {
              keyword: args.keyword as string | undefined,
              position: args.position as string | undefined,
              skills: args.skills as string[] | undefined,
              minYearsOfExperience: args.minYearsOfExperience as number | undefined,
              maxYearsOfExperience: args.maxYearsOfExperience as number | undefined,
              education: args.education as string | undefined,
              sortBy: (args.sortBy as any) || 'relevance',
              sortOrder: (args.sortOrder as any) || 'desc',
              limit: args.limit as number | undefined,
              offset: args.offset as number | undefined,
            };

            const result = await this.resumeService.searchResumes(searchDto);
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      success: true,
                      total: result.total,
                      limit: result.limit,
                      offset: result.offset,
                      resumes: result.resumes.map((r) => ({
                        id: r.id,
                        name: r.name,
                        position: r.position,
                        email: r.email,
                        phone: r.phone,
                        yearsOfExperience: r.yearsOfExperience,
                        skills: r.skills,
                        education: r.education,
                        university: r.university,
                        major: r.major,
                        summary: r.summary,
                        score: r.score,
                        receivedDate: r.receivedDate?.toISOString(),
                        // 添加下载相关字段
                        fileName: r.fileName,
                        filePath: r.filePath,
                        downloadUri: r.filePath ? `resume://download/${r.id}` : undefined,
                      })),
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          case 'get_resume_by_id': {
            const id = args.id as string;
            const resume = await this.resumeService.getResumeById(id);
            if (!resume) {
              return {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify({ success: false, error: '简历未找到' }, null, 2),
                  },
                ],
                isError: true,
              };
            }
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      success: true,
                      resume: {
                        id: resume.id,
                        name: resume.name,
                        email: resume.email,
                        phone: resume.phone,
                        position: resume.position,
                        yearsOfExperience: resume.yearsOfExperience,
                        skills: resume.skills,
                        education: resume.education,
                        university: resume.university,
                        major: resume.major,
                        summary: resume.summary,
                        receivedDate: resume.receivedDate?.toISOString(),
                        source: resume.source,
                        fileName: resume.fileName,
                        filePath: resume.filePath,
                        downloadUri: resume.filePath ? `resume://download/${resume.id}` : undefined,
                        rawText: resume.rawText?.substring(0, 1000), // 限制返回的文本长度
                        metadata: resume.metadata,
                      },
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          case 'get_all_resumes': {
            const resumes = await this.resumeService.getAllResumes();
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      success: true,
                      count: resumes.length,
                      resumes: resumes.map((r) => ({
                        id: r.id,
                        name: r.name,
                        position: r.position,
                        email: r.email,
                        yearsOfExperience: r.yearsOfExperience,
                        receivedDate: r.receivedDate?.toISOString(),
                        fileName: r.fileName,
                        filePath: r.filePath,
                        downloadUri: r.filePath ? `resume://download/${r.id}` : undefined,
                      })),
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          case 'delete_resume': {
            const id = args.id as string;
            const success = await this.resumeService.deleteResume(id);
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    { success, message: success ? '简历已删除' : '简历未找到' },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          case 'get_statistics': {
            const stats = await this.resumeService.getStatistics();
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({ success: true, statistics: stats }, null, 2),
                },
              ],
            };
          }

          default:
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({ success: false, error: `未知工具: ${name}` }, null, 2),
                },
              ],
              isError: true,
            };
        }
      } catch (error) {
        this.logger.error(
          `工具调用失败: ${name} - ${error.message}`,
          error.stack,
          'McpServerService',
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ success: false, error: error.message || '未知错误' }, null, 2),
            },
          ],
          isError: true,
        };
      }
    });

    // 注册资源列表处理器
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      const allResumes = await this.resumeService.getAllResumes();
      const resources = [
        {
          uri: 'resume://all',
          name: '所有简历',
          description: '获取所有简历的列表',
          mimeType: 'application/json',
        },
        {
          uri: 'resume://statistics',
          name: '简历统计',
          description: '获取简历统计信息',
          mimeType: 'application/json',
        },
        // 为每个简历添加下载资源
        ...allResumes
          .filter((r) => r.filePath)
          .map((r) => ({
            uri: `resume://download/${r.id}`,
            name: `下载简历: ${r.name || r.fileName || r.id}`,
            description: `下载简历文件: ${r.fileName || '未知文件名'}`,
            mimeType: this.getMimeType(r.fileName || ''),
          })),
      ];
      return { resources };
    });

    // 注册资源读取处理器
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;

      try {
        if (uri === 'resume://all') {
          const resumes = await this.resumeService.getAllResumes();
          return {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(
                  {
                    count: resumes.length,
                    resumes: resumes.map((r) => ({
                      id: r.id,
                      name: r.name,
                      position: r.position,
                      email: r.email,
                      yearsOfExperience: r.yearsOfExperience,
                      receivedDate: r.receivedDate?.toISOString(),
                      fileName: r.fileName,
                      filePath: r.filePath,
                      downloadUri: r.filePath ? `resume://download/${r.id}` : undefined,
                    })),
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        if (uri === 'resume://statistics') {
          const stats = await this.resumeService.getStatistics();
          return {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(stats, null, 2),
              },
            ],
          };
        }

        // 处理简历文件下载
        const downloadMatch = uri.match(/^resume:\/\/download\/(.+)$/);
        if (downloadMatch) {
          const resumeId = downloadMatch[1];
          const resume = await this.resumeService.getResumeById(resumeId);

          if (!resume) {
            return {
              contents: [
                {
                  uri,
                  mimeType: 'text/plain',
                  text: `错误: 简历未找到 (ID: ${resumeId})`,
                },
              ],
            };
          }

          if (!resume.filePath) {
            return {
              contents: [
                {
                  uri,
                  mimeType: 'text/plain',
                  text: `错误: 简历文件路径不存在`,
                },
              ],
            };
          }

          // 读取文件内容
          if (!fs.existsSync(resume.filePath)) {
            return {
              contents: [
                {
                  uri,
                  mimeType: 'text/plain',
                  text: `错误: 文件不存在: ${resume.filePath}`,
                },
              ],
            };
          }

          const fileContent = fs.readFileSync(resume.filePath);
          const mimeType = this.getMimeType(resume.fileName || '');

          return {
            contents: [
              {
                uri,
                mimeType,
                blob: Buffer.from(fileContent).toString('base64'),
              },
            ],
          };
        }

        return {
          contents: [
            {
              uri,
              mimeType: 'text/plain',
              text: `未知资源: ${uri}`,
            },
          ],
        };
      } catch (error) {
        this.logger.error(
          `读取资源失败: ${uri} - ${error.message}`,
          error.stack,
          'McpServerService',
        );
        return {
          contents: [
            {
              uri,
              mimeType: 'text/plain',
              text: `错误: ${error.message}`,
            },
          ],
        };
      }
    });
  }

  private getMimeType(fileName: string): string {
    const ext = fileName.toLowerCase().split('.').pop() || '';
    const mimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    return mimeTypes[ext] || 'application/octet-stream';
  }

  async start() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    this.logger.log('MCP服务器已启动', 'McpServerService');
  }
}
