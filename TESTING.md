# MCP 服务器测试指南

本文档介绍如何测试 MCP 服务器的所有功能。

## 方法 1: 使用测试脚本（推荐）

### 1. 构建项目

```bash
npm run build
```

### 2. 运行测试脚本

```bash
npx ts-node test-mcp.ts
```

测试脚本会自动测试以下功能：
- ✅ 列出所有工具
- ✅ 列出所有资源
- ✅ 获取所有简历
- ✅ 获取统计信息
- ✅ 搜索简历
- ✅ 从邮箱获取简历（可选）
- ✅ 读取资源

## 方法 2: 使用 MCP Inspector（官方工具）

MCP Inspector 是官方提供的可视化测试工具。

### 安装

```bash
npm install -g @modelcontextprotocol/inspector
```

### 使用

```bash
mcp-inspector node dist/src/main.js
```

**注意**: NestJS 构建后的文件在 `dist/src/` 目录下。

然后在浏览器中打开显示的 URL（通常是 `http://localhost:5173`），你可以：
- 查看所有可用的工具和资源
- 测试每个工具的调用
- 查看请求和响应

## 方法 3: 手动测试（通过 JSON-RPC）

### 1. 启动服务器

```bash
npm run build
node dist/main.js
```

服务器会通过 stdio 接收 JSON-RPC 请求。

### 2. 发送测试请求

创建一个测试文件 `test-request.json`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list",
  "params": {}
}
```

然后通过管道发送：

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | node dist/src/main.js
```

**注意**: NestJS 构建后的文件在 `dist/src/` 目录下。

## 方法 4: 在 Claude Desktop 中测试

### 1. 配置 Claude Desktop

编辑配置文件（macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`）：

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

**注意**: 路径应该是 `dist/src/main.js`，不是 `dist/main.js`。

### 2. 重启 Claude Desktop

### 3. 在 Claude 中测试

在 Claude 中尝试以下命令：

- "列出所有可用的工具"
- "从邮箱获取最新的简历"
- "搜索有 Java 经验的简历"
- "显示简历统计信息"
- "获取所有简历"

## 测试用例

### 测试工具调用

#### 1. 获取所有简历

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "get_all_resumes",
    "arguments": {}
  }
}
```

#### 2. 搜索简历

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "search_resumes",
    "arguments": {
      "keyword": "Java",
      "position": "后端工程师",
      "minYearsOfExperience": 3,
      "limit": 10
    }
  }
}
```

#### 3. 从邮箱获取简历

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "fetch_resumes_from_email",
    "arguments": {
      "limit": 5
    }
  }
}
```

#### 4. 获取统计信息

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "method": "tools/call",
  "params": {
    "name": "get_statistics",
    "arguments": {}
  }
}
```

#### 5. 根据 ID 获取简历

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "method": "tools/call",
  "params": {
    "name": "get_resume_by_id",
    "arguments": {
      "id": "简历ID"
    }
  }
}
```

#### 6. 删除简历

```json
{
  "jsonrpc": "2.0",
  "id": 6,
  "method": "tools/call",
  "params": {
    "name": "delete_resume",
    "arguments": {
      "id": "简历ID"
    }
  }
}
```

### 测试资源读取

#### 1. 读取所有简历资源

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "resources/read",
  "params": {
    "uri": "resume://all"
  }
}
```

#### 2. 读取统计信息资源

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "method": "resources/read",
  "params": {
    "uri": "resume://statistics"
  }
}
```

## 调试技巧

### 查看日志

```bash
# 实时查看日志
tail -f logs/app-$(date +%Y-%m-%d).log

# 查看最近的错误
grep ERROR logs/app-$(date +%Y-%m-%d).log
```

### 启用调试模式

```bash
DEBUG=* node dist/main.js
```

### 检查服务器状态

确保服务器正常启动，查看日志中是否有：
- `MCP服务器已启动`
- `简历筛选 MCP 服务器启动中...`
- `成功连接到邮件服务器`（如果配置了邮件）

## 常见问题

### 1. 连接失败

**问题**: 无法连接到 MCP 服务器

**解决**:
- 检查 `dist/main.js` 是否存在
- 确保已运行 `npm run build`
- 检查日志文件中的错误信息

### 2. 工具调用失败

**问题**: 调用工具时返回错误

**解决**:
- 检查参数格式是否正确
- 查看日志文件了解详细错误
- 确保相关服务（如邮件服务）已正确配置

### 3. 邮件服务连接失败

**问题**: 无法连接邮件服务器

**解决**:
- 检查 `.env` 文件中的邮件配置
- 确认使用了正确的授权码（不是密码）
- 检查网络连接和防火墙设置

## 性能测试

### 测试大量简历

```bash
# 获取大量简历
echo '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"fetch_resumes_from_email","arguments":{"limit":100}}}' | node dist/src/main.js
```

### 测试搜索性能

```bash
# 复杂搜索
echo '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_resumes","arguments":{"keyword":"Java","skills":["Spring","MySQL"],"minYearsOfExperience":3}}}' | node dist/src/main.js
```

## 自动化测试

可以创建自动化测试脚本，定期测试所有功能：

```bash
#!/bin/bash
# test-all.sh

echo "测试 MCP 服务器..."
npx ts-node test-mcp.ts

if [ $? -eq 0 ]; then
  echo "✅ 所有测试通过"
else
  echo "❌ 测试失败"
  exit 1
fi
```

