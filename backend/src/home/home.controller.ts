import { Controller, Get, Query } from '@nestjs/common';
import { HomeService } from './home.service.js';

@Controller('home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  /** 기본은 미국. ?market=kr 이면 한국 날씨·흐름 (KRX 전 종목에서 계산, Phase 9 B2) */
  @Get()
  get(@Query('market') market?: string) {
    return this.home.get(market === 'kr' ? 'kr' : 'us');
  }
}
