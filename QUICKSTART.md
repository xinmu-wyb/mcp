# 快速启动指南

## 1. 安装依赖

```bash
npm install
```

## 2. 配置环境变量

复制示例配置文件：

```bash
cp env.example .env
```

编辑 `.env` 文件，配置你的邮件服务器信息：

```env
IMAP_HOST=imap.163.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=your-email@163.com
IMAP_PASS=your-authorization-code
IMAP_MAILBOX=INBOX
```

### 163 邮箱配置步骤

1. 登录 163 邮箱网页版：https://mail.163.com
2. 进入"设置" → "POP3/SMTP/IMAP"
3. 开启"IMAP/SMTP服务"
4. 生成授权码（不是登录密码）
5. 将生成的授权码填入 `IMAP_PASS`
6. 将你的 163 邮箱地址填入 `IMAP_USER`（例如：yourname@163.com）

## 3. 构建项目

```bash
npm run build
```

## 4. 运行服务器

```bash
npm run start:prod
```

或者开发模式（自动重新编译）：

```bash
npm run start:dev
```

## 5. 在 Claude Desktop 中配置

编辑 Claude Desktop 配置文件（macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`，Windows: `%APPDATA%\Claude\claude_desktop_config.json`）：

```json
{
  "mcpServers": {
    "resume-filter": {
      "command": "node",
      "args": ["/绝对路径/to/mcp-resume/dist/src/main.js"]
    }
  }
}
```

**注意**: 
- 将 `/绝对路径/to/mcp-resume` 替换为你的实际项目路径
- NestJS 构建后的文件在 `dist/src/` 目录下，路径应该是 `dist/src/main.js`

## 6. 使用示例

配置完成后，你可以在 Claude 中这样使用：

- "从邮箱中获取最新的简历"
- "搜索有3年以上Java开发经验的简历"
- "查找会Spring和MySQL的后端工程师简历"
- "按经验排序显示所有简历"
- "显示简历统计信息"

## 故障排除

### 邮件连接失败

- 检查 IMAP 配置是否正确
- 确认使用了授权码（163 邮箱）
- 检查防火墙设置

### 文件解析失败

- 确认简历文件格式为 PDF、DOC 或 DOCX
- 检查文件大小是否超过限制（默认 10MB）

### MCP 连接问题

- 确认服务器已成功启动
- 检查 Claude Desktop 配置文件路径是否正确
- 查看日志文件：`./logs/app-YYYY-MM-DD.log`

## 开发调试

```bash
# 查看日志
tail -f logs/app-$(date +%Y-%m-%d).log

# 运行测试
npm test

# 代码格式化
npm run format

# 代码检查
npm run lint
```
