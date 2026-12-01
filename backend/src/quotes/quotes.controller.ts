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
}
