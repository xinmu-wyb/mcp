# 项目结构说明

## 目录结构

```
mcp-resume/
├── src/                          # 源代码目录
│   ├── common/                   # 通用模块
│   │   ├── common.module.ts      # 通用模块定义
│   │   ├── dto/                  # 数据传输对象
│   │   │   └── resume.dto.ts     # 简历相关DTO
│   │   ├── interfaces/           # 接口定义
│   │   │   └── resume.interface.ts # 简历相关接口
│   │   └── logger/                # 日志服务
│   │       └── logger.service.ts  # 自定义日志服务
│   ├── config/                    # 配置模块
│   │   └── configuration.ts     # 应用配置
│   ├── email/                     # 邮件服务模块
│   │   ├── email.module.ts       # 邮件模块定义
│   │   └── email.service.ts      # 邮件服务实现
│   ├── parser/                    # 文件解析模块
│   │   ├── parser.module.ts      # 解析模块定义
│   │   └── parser.service.ts     # 文件解析服务
│   ├── resume/                    # 简历服务模块
│   │   ├── resume.module.ts      # 简历模块定义
│   │   └── resume.service.ts     # 简历服务实现
│   ├── search/                    # 搜索服务模块
│   │   ├── search.module.ts      # 搜索模块定义
│   │   └── search.service.ts     # 搜索和排序服务
│   ├── mcp/                       # MCP服务器模块
│   │   ├── mcp.module.ts         # MCP模块定义
│   │   └── mcp-server.service.ts  # MCP服务器实现
│   ├── app.module.ts              # 应用根模块
│   └── main.ts                    # 应用入口文件
├── dist/                          # 编译输出目录（构建后生成）
├── logs/                          # 日志文件目录（运行时生成）
├── storage/                       # 简历文件存储目录（运行时生成）
│   └── resumes/                   # 简历文件存储
├── package.json                   # 项目依赖配置
├── tsconfig.json                  # TypeScript配置
├── nest-cli.json                  # Nest.js CLI配置
├── .eslintrc.js                   # ESLint配置
├── .prettierrc                    # Prettier配置
├── .gitignore                     # Git忽略文件
├── env.example                    # 环境变量示例
├── README.md                      # 项目说明文档
├── QUICKSTART.md                  # 快速启动指南
└── PROJECT_STRUCTURE.md           # 本文件
```

## 模块说明

### 1. Common Module (通用模块)

- **CustomLoggerService**: 自定义日志服务，支持文件和控制台日志
- **DTOs**: 数据传输对象，用于数据验证和转换
- **Interfaces**: TypeScript 接口定义

### 2. Email Module (邮件模块)

- **EmailService**:
  - IMAP 连接管理
  - 邮件获取和解析
  - 附件提取和下载
  - 邮件标记为已读

### 3. Parser Module (解析模块)

- **ParserService**:
  - PDF 文件解析（pdf-parse）
  - Word 文档解析（mammoth）
  - 简历信息提取（姓名、邮箱、电话、职位、技能等）

### 4. Resume Module (简历模块)

- **ResumeService**:
  - 从邮箱获取简历
  - 简历存储和管理
  - 简历搜索和排序
  - 简历统计信息
  - 简历删除

### 5. Search Module (搜索模块)

- **SearchService**:
  - 多维度评分算法
  - 关键词匹配
  - 职位、技能、经验匹配
  - 智能排序（相关性、日期、经验、姓名）

### 6. MCP Module (MCP服务器模块)

- **McpServerService**:
  - MCP 协议实现
  - 工具注册（6个工具）
  - 资源注册（2个资源）
  - 与 AI 助手集成

## 数据流

1. **邮件获取流程**:

   ```
   EmailService → 获取邮件 → 提取附件 → ParserService → 解析文件 → ResumeService → 存储简历
   ```

2. **搜索流程**:

   ```
   MCP工具调用 → ResumeService → SearchService → 评分和排序 → 返回结果
   ```

3. **MCP 通信流程**:
   ```
   AI助手 → MCP协议 → McpServerService → ResumeService/SearchService → 返回结果 → AI助手
   ```

## 核心功能

### MCP 工具列表

1. `fetch_resumes_from_email` - 从邮箱获取简历
2. `search_resumes` - 搜索简历
3. `get_resume_by_id` - 获取单个简历
4. `get_all_resumes` - 获取所有简历
5. `delete_resume` - 删除简历
6. `get_statistics` - 获取统计信息

### MCP 资源列表

1. `resume://all` - 所有简历列表
2. `resume://statistics` - 简历统计信息

## 配置项

所有配置通过环境变量管理，主要配置项：

- **邮件配置**: IMAP_HOST, IMAP_PORT, IMAP_USER, IMAP_PASS
- **存储配置**: RESUME_STORAGE_PATH, MAX_FILE_SIZE
- **搜索配置**: SEARCH_DEFAULT_LIMIT, SEARCH_MAX_LIMIT
- **日志配置**: LOG_LEVEL, LOG_FILE_ENABLED, LOG_FILE_PATH

## 扩展点

### 添加新的搜索维度

在 `SearchService` 中：

1. 添加新的匹配方法
2. 更新权重配置
3. 在 `calculateScore` 中集成

### 添加新的文件格式支持

在 `ParserService` 中：

1. 添加新的解析方法
2. 更新 `supportedFormats` 配置
3. 在 `parseResume` 中添加分支

### 添加新的 MCP 工具

在 `McpServerService` 中：

1. 在 `ListToolsRequestSchema` 处理器中添加工具定义
2. 在 `CallToolRequestSchema` 处理器中添加工具实现

## 注意事项

1. **邮件连接**: 需要配置正确的 IMAP 服务器信息，Gmail 需要使用应用专用密码
2. **文件存储**: 简历文件存储在本地，需要定期清理
3. **内存管理**: 大量简历可能占用内存，考虑添加持久化存储（数据库）
4. **错误处理**: 所有服务都包含错误处理和日志记录
5. **类型安全**: 使用 TypeScript 确保类型安全
