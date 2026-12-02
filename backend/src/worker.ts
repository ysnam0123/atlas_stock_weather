import './common/env.js';
import { spawn } from 'node:child_process';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

// 스케줄러 + 분석 워커. HTTP 서버 없이 계속 떠 있는다.
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();

// 맥이 잠들면 작업이 잠깐 깨는 몇 초씩만 돌다 시간 초과로 실패한다 (2026-11-26~12-01 실제로 발생).
// 워커가 떠 있는 동안 유휴 잠자기를 막는다. -w: 워커가 끝나면 caffeinate도 같이 끝난다. 뚜껑을 닫으면 그래도 잠든다.
if (process.platform === 'darwin') {
  const keepAwake = spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
  keepAwake.on('error', (e) => Logger.warn(`caffeinate 실행 실패: ${e.message}`, 'worker'));
  Logger.log('워커가 떠 있는 동안 맥 잠자기를 막음 (caffeinate)', 'worker');
}
