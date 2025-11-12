#!/usr/bin/env ts-node
/**
 * MCP 服务器测试脚本
 * 用于测试所有 MCP 工具和资源
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as path from 'path';
import * as fs from 'fs';

const PROJECT_ROOT = path.resolve(__dirname);

async function testMCP() {
  console.log('🚀 开始测试 MCP 服务器...\n');

  // 服务器路径（NestJS 构建后文件在 dist/src/ 目录下）
  const serverPath = path.join(PROJECT_ROOT, 'dist', 'src', 'main.js');

  // 检查文件是否存在
  if (!fs.existsSync(serverPath)) {
    console.error(`❌ 错误: 找不到服务器文件 ${serverPath}`);
    console.error('请先运行: npm run build');
    process.exit(1);
  }

  // 创建客户端传输
  const transport = new StdioClientTransport({
    command: 'node',
    args: [serverPath],
    env: process.env,
  });

  const client = new Client(
    {
      name: 'mcp-test-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  );

  try {
    // 连接到服务器
    await client.connect(transport);
    console.log('✅ 已连接到 MCP 服务器\n');

    // 测试 1: 列出所有工具
    console.log('📋 测试 1: 列出所有工具');
    const tools = await client.listTools();
    console.log(`找到 ${tools.tools.length} 个工具:`);
    tools.tools.forEach((tool) => {
      console.log(`  - ${tool.name}: ${tool.description}`);
    });
    console.log('');

    // 测试 2: 列出所有资源
    console.log('📋 测试 2: 列出所有资源');
    const resources = await client.listResources();
    console.log(`找到 ${resources.resources.length} 个资源:`);
    resources.resources.forEach((resource) => {
      console.log(`  - ${resource.uri}: ${resource.name}`);
    });
    console.log('');

    // 测试 3: 获取所有简历
    console.log('📋 测试 3: 获取所有简历');
    try {
      const allResumesResult = await client.callTool({
        name: 'get_all_resumes',
        arguments: {},
      });
      const allResumes = JSON.parse(allResumesResult.content[0].text);
      console.log(`✅ 成功获取 ${allResumes.count} 份简历`);
      if (allResumes.resumes.length > 0) {
        console.log('全部简历:');
        allResumes.resumes.forEach((resume: any) => {
          console.log(`  - ${resume.name || '未知'} (${resume.position || '无职位'})`);
        });
      }
    } catch (error: any) {
      console.log(`❌ 失败: ${error.message}`);
    }
    console.log('');

    // 测试 4: 获取统计信息
    console.log('📋 测试 4: 获取统计信息');
    try {
      const statsResult = await client.callTool({
        name: 'get_statistics',
        arguments: {},
      });
      const stats = JSON.parse(statsResult.content[0].text);
      console.log('✅ 统计信息:');
      console.log(`  总数: ${stats.statistics.total}`);
      console.log(`  按职位: ${Object.keys(stats.statistics.byPosition).length} 种`);
      console.log(`  按经验: ${Object.keys(stats.statistics.byExperience).length} 种`);
      console.log(`  按教育: ${Object.keys(stats.statistics.byEducation).length} 种`);
    } catch (error: any) {
      console.log(`❌ 失败: ${error.message}`);
    }
    console.log('');

    // 测试 5: 搜索简历（如果有简历的话）
    console.log('📋 测试 5: 搜索简历');
    try {
      const searchResult = await client.callTool({
        name: 'search_resumes',
        arguments: {
          keyword: 'Python',
          limit: 50,
        },
      });
      const search = JSON.parse(searchResult.content[0].text);
      console.log(`✅ 搜索完成，找到 ${search.total} 份简历`);
      if (search.resumes.length > 0) {
        console.log('结果:');
        search.resumes.forEach((resume: any) => {
          console.log(
            `  - ${resume.name || '未知'} (${resume.position || '无职位'}) - 评分: ${resume.score?.toFixed(2) || 'N/A'}`,
          );
        });
      }
    } catch (error: any) {
      console.log(`❌ 失败: ${error.message}`);
    }
    console.log('');

    // 测试 6: 从邮箱获取简历（可选，需要邮件配置）
    console.log('📋 测试 6: 从邮箱获取简历（可选）');
    console.log('提示: 此测试需要配置邮件服务器，如果未配置将跳过');
    try {
      const fetchResult = await client.callTool({
        name: 'fetch_resumes_from_email',
        arguments: {},
      });
      const fetch = JSON.parse(fetchResult.content[0].text);
      console.log(`✅ 成功获取 ${fetch.count} 份新简历`);
      if (fetch.resumes.length > 0) {
        fetch.resumes.forEach((resume: any) => {
          console.log(`  - ${resume.name || '未知'} (${resume.position || '无职位'})`);
        });
      }
    } catch (error: any) {
      console.log(`⚠️  跳过: ${error.message}`);
    }
    console.log('');

    // 测试 7: 读取资源
    console.log('📋 测试 7: 读取资源');
    try {
      const resourceResult = await client.readResource({
        uri: 'resume://statistics',
      });
      const content = resourceResult.contents[0];
      const text = typeof content === 'string' ? content : (content as any).text;
      const resource = JSON.parse(text);
      console.log('✅ 成功读取资源 resume://statistics');
      console.log(`  总数: ${resource.total}`);
    } catch (error: any) {
      console.log(`❌ 失败: ${error.message}`);
    }
    console.log('');

    console.log('✅ 所有测试完成！');
  } catch (error: any) {
    console.error('❌ 测试失败:', error);
    if (error.stack) {
      console.error('错误堆栈:', error.stack);
    }
    process.exit(1);
  } finally {
    await client.close();
  }
}

// 运行测试
testMCP().catch((error) => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
