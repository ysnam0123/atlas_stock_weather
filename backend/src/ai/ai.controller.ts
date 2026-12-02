import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import type { AiMarket } from './markets.js';
import { AiService } from './ai.service.js';

@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** ?market=kr 이면 한국 계좌 (기본 미국) */
  @Get()
  duel(@Query('market') market?: string) {
    return this.ai.duel(toMarket(market));
  }

  /** 시작 자금을 정해 AI v1·v2 계좌를 같은 금액으로 새로 연다 (이전 계좌들은 끝난다) */
  @Post('account')
  start(@Body() body: { startCapital: number; market?: string }) {
    return this.ai.startAccounts(body.startCapital, toMarket(body.market));
  }

  /** 지금 한 번 실행. 스캔에 몇 분 걸려서 기다리지 않는다 */
  @Post('run')
  @HttpCode(202)
  run(@Query('market') market?: string) {
    return this.ai.trigger(toMarket(market));
  }
}

const toMarket = (m?: string): AiMarket => (m === 'kr' ? 'kr' : 'us');
