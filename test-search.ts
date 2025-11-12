#!/usr/bin/env ts-node
/**
 * 测试 search_resumes 功能的独立脚本
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as path from 'path';
import * as fs from 'fs';

const PROJECT_ROOT = path.resolve(__dirname);

async function testSearch() {
  console.log('🔍 测试 search_resumes 功能...\n');

  const serverPath = path.join(PROJECT_ROOT, 'dist', 'src', 'main.js');

  if (!fs.existsSync(serverPath)) {
    console.error(`❌ 错误: 找不到服务器文件 ${serverPath}`);
    console.error('请先运行: npm run build');
    process.exit(1);
  }

  const transport = new StdioClientTransport({
    command: 'node',
    args: [serverPath],
    env: process.env,
  });

  const client = new Client(
    {
      name: 'search-test-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  );

  try {
    await client.connect(transport);
    console.log('✅ 已连接到 MCP 服务器\n');

    // 测试用例列表
    const testCases = [
      {
        name: '测试 11: 按学历搜索 - 本科',
        args: {
          education: '本科',
          limit: 50,
        },
      },
    ];

    for (const testCase of testCases) {
      console.log(`📋 ${testCase.name}`);
      try {
        const searchResult = await client.callTool({
          name: 'search_resumes',
          arguments: testCase.args,
        });

        const result = JSON.parse(searchResult.content[0].text);

        if (result.success) {
          console.log(`✅ 搜索成功:`);
          console.log(`   总数: ${result.total}`);
          console.log(`   返回: ${result.resumes.length} 份`);
          console.log(`   限制: ${result.limit}, 偏移: ${result.offset}\n`);

          if (result.resumes.length > 0) {
            console.log('   结果:');
            result.resumes.forEach((resume: any, index: number) => {
              console.log(
                `   ${index + 1}. ${resume.name || '未知'} - ${resume.position || '无职位'}`,
              );
              if (resume.score !== undefined) {
                console.log(`      评分: ${resume.score.toFixed(2)}`);
              }
              if (resume.yearsOfExperience !== undefined) {
                console.log(`      经验: ${resume.yearsOfExperience} 年`);
              }
              if (resume.education) {
                console.log(`      学历: ${resume.education}`);
              }
              if (resume.university) {
                console.log(`      毕业院校: ${resume.university}`);
              }
              if (resume.major) {
                console.log(`      专业: ${resume.major}`);
              }
              if (resume.email) {
                console.log(`      邮箱: ${resume.email}`);
              }
              if (resume.phone) {
                console.log(`      电话: ${resume.phone}`);
              }
              if (resume.skills && resume.skills.length > 0) {
                console.log(`      技能: ${resume.skills.slice(0, 3).join(', ')}`);
              }
            });
          } else {
            console.log('   (无匹配结果)');
          }
        } else {
          console.log(`❌ 搜索失败: ${result.error || '未知错误'}`);
        }
      } catch (error: any) {
        console.log(`❌ 测试失败: ${error.message}`);
      }
      console.log('');
    }

    console.log('✅ 所有搜索测试完成！');
  } catch (error: any) {
    console.error('❌ 连接失败:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

testSearch().catch((error) => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
