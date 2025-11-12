#!/usr/bin/env ts-node
/**
 * 测试 fetch_resumes_from_email 功能的独立脚本
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as path from 'path';
import * as fs from 'fs';

const PROJECT_ROOT = path.resolve(__dirname);

async function testFetchEmail() {
  console.log('📧 测试 fetch_resumes_from_email 功能...\n');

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
      name: 'fetch-email-test-client',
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
        name: '测试 1: 获取所有未读邮件中的简历（无限制）',
        args: {},
        description: '获取邮箱中所有未读邮件的简历附件',
      },
      {
        name: '测试 2: 获取最近 30 天的简历',
        args: {
          since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        description: '获取最近 30 天内的简历',
      },
    ];

    for (const testCase of testCases) {
      console.log(`📋 ${testCase.name}`);
      console.log(`   说明: ${testCase.description}\n`);

      try {
        const fetchResult = await client.callTool({
          name: 'fetch_resumes_from_email',
          arguments: testCase.args,
        });

        const result = JSON.parse(fetchResult.content[0].text);

        if (result.success) {
          console.log(`✅ 获取成功:`);
          console.log(`   获取到: ${result.count} 份简历\n`);

          if (result.resumes && result.resumes.length > 0) {
            console.log('   简历详情:');
            result.resumes.forEach((resume: any, index: number) => {
              console.log(`\n   ${index + 1}. ${resume.name || '未知姓名'}`);
              console.log(`      ID: ${resume.id}`);
              if (resume.position) {
                console.log(`      职位: ${resume.position}`);
              }
              if (resume.email) {
                console.log(`      邮箱: ${resume.email}`);
              }
              if (resume.phone) {
                console.log(`      电话: ${resume.phone}`);
              }
              if (resume.yearsOfExperience !== undefined) {
                console.log(`      工作经验: ${resume.yearsOfExperience} 年`);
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
              if (resume.skills && resume.skills.length > 0) {
                console.log(
                  `      技能: ${resume.skills.slice(0, 5).join(', ')}${resume.skills.length > 5 ? '...' : ''}`,
                );
              }
              if (resume.receivedDate) {
                console.log(
                  `      接收日期: ${new Date(resume.receivedDate).toLocaleString('zh-CN')}`,
                );
              }
              if (resume.fileName) {
                console.log(`      文件名: ${resume.fileName}`);
              }
              if (resume.filePath) {
                console.log(`      文件路径: ${resume.filePath}`);
              }
              if (resume.downloadUri) {
                console.log(`      📥 下载链接: ${resume.downloadUri}`);
              } else {
                console.log(`      ⚠️  无下载链接（文件路径不存在）`);
              }
            });
          } else {
            console.log('   (未获取到新简历)');
            console.log('   提示: 可能是邮箱中没有未读邮件，或者邮件中没有简历附件');
          }
        } else {
          console.log(`❌ 获取失败: ${result.error || '未知错误'}`);
        }
      } catch (error: any) {
        console.log(`❌ 测试失败: ${error.message}`);
        if (error.stack) {
          console.log(`   错误堆栈: ${error.stack.split('\n').slice(0, 3).join('\n')}`);
        }
        console.log('\n   提示: 请检查以下配置:');
        console.log('   1. 环境变量 IMAP_HOST, IMAP_PORT, IMAP_USER, IMAP_PASS 是否正确配置');
        console.log('   2. 邮箱是否开启了 IMAP 服务');
        console.log('   3. 授权码是否正确（163 邮箱需要使用授权码，不是登录密码）');
        console.log('   4. 网络连接是否正常');
      }
      console.log('\n' + '='.repeat(60) + '\n');
    }
    console.log('✅ 所有测试完成！');
  } catch (error: any) {
    console.error('❌ 连接失败:', error);
    if (error.stack) {
      console.error('错误堆栈:', error.stack);
    }
    process.exit(1);
  } finally {
    await client.close();
  }
}

testFetchEmail().catch((error) => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
