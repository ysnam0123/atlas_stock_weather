import { Controller, Get, Query } from '@nestjs/common';
import { QuotesService } from './quotes.service.js';

@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  /** 토스 현재가. ?symbols=NVDA,005930 */
  @Get()
  get(@Query('symbols') symbols = '') {
    return this.quotes.get(symbols.split(','));
  }

  /** 원/달러 환율 (마지막 종가). 미국·한국 잔고를 원으로 합칠 때 쓴다 */
  @Get('fx')
  fx() {
    return this.quotes.fx();
  }
}
