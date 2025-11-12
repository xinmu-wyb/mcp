#!/usr/bin/env ts-node
/**
 * 测试 get_statistics 功能的独立脚本
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as path from 'path';
import * as fs from 'fs';

const PROJECT_ROOT = path.resolve(__dirname);

async function testStatistics() {
  console.log('📊 测试 get_statistics 功能...\n');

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
      name: 'statistics-test-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  );

  try {
    await client.connect(transport);
    console.log('✅ 已连接到 MCP 服务器\n');

    // 测试 1: 获取统计信息
    console.log('📋 测试 1: 获取统计信息');
    try {
      const statsResult = await client.callTool({
        name: 'get_statistics',
        arguments: {},
      });

      const result = JSON.parse(statsResult.content[0].text);

      if (result.success) {
        const stats = result.statistics;
        console.log('✅ 统计信息获取成功:\n');
        console.log(`📈 总数: ${stats.total} 份简历\n`);

        // 按职位统计
        if (Object.keys(stats.byPosition).length > 0) {
          console.log('💼 按职位分布:');
          Object.entries(stats.byPosition)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .forEach(([position, count]) => {
              console.log(`   ${position}: ${count} 份`);
            });
          console.log('');
        } else {
          console.log('💼 按职位分布: 暂无数据\n');
        }

        // 按经验统计
        if (Object.keys(stats.byExperience).length > 0) {
          console.log('⏳ 按经验分布:');
          Object.entries(stats.byExperience)
            .sort((a, b) => {
              // 按经验范围排序
              const order = ['0-1年', '1-3年', '3-5年', '5-10年', '10年以上'];
              return order.indexOf(a[0]) - order.indexOf(b[0]);
            })
            .forEach(([range, count]) => {
              console.log(`   ${range}: ${count} 份`);
            });
          console.log('');
        } else {
          console.log('⏳ 按经验分布: 暂无数据\n');
        }

        // 按教育背景统计
        if (Object.keys(stats.byEducation).length > 0) {
          console.log('🎓 按学历分布:');
          Object.entries(stats.byEducation)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .forEach(([education, count]) => {
              console.log(`   ${education}: ${count} 份`);
            });
          console.log('');
        } else {
          console.log('🎓 按学历分布: 暂无数据\n');
        }

        // 按毕业院校统计
        if (stats.byUniversity && Object.keys(stats.byUniversity).length > 0) {
          console.log('🏫 按毕业院校分布:');
          Object.entries(stats.byUniversity)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .slice(0, 10) // 只显示前10个
            .forEach(([university, count]) => {
              console.log(`   ${university}: ${count} 份`);
            });
          console.log('');
        } else {
          console.log('🏫 按毕业院校分布: 暂无数据\n');
        }

        // 按专业统计
        if (stats.byMajor && Object.keys(stats.byMajor).length > 0) {
          console.log('📚 按专业分布:');
          Object.entries(stats.byMajor)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .slice(0, 10) // 只显示前10个
            .forEach(([major, count]) => {
              console.log(`   ${major}: ${count} 份`);
            });
          console.log('');
        } else {
          console.log('📚 按专业分布: 暂无数据\n');
        }

        // 输出完整 JSON（用于调试）
        console.log('📄 完整统计信息 (JSON):');
        console.log(JSON.stringify(stats, null, 2));
      } else {
        console.log(`❌ 获取统计信息失败: ${result.error || '未知错误'}`);
      }
    } catch (error: any) {
      console.error(`❌ 测试失败: ${error.message}`);
      if (error.stack) {
        console.error('错误堆栈:', error.stack);
      }
    }

    console.log('\n✅ 测试完成！');
  } catch (error: any) {
    console.error('❌ 连接失败:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

testStatistics().catch((error) => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
