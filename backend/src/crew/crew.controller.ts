import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { BoardService } from './board.service.js';
import { CrewService } from './crew.service.js';
import type { Market } from './roster.js';

const toMarket = (m?: string): Market => (m === 'us' ? 'us' : 'kr');

@Controller('crew')
export class CrewController {
  constructor(
    private readonly crew: CrewService,
    private readonly board: BoardService,
  ) {}

  @Get()
  overview(@Query('market') market?: string) {
    return this.crew.overview(toMarket(market));
  }

  @Put('follow')
  follow(@Body() b: { market?: string; id: string | null; budget?: number }) {
    return this.crew.setFollow(toMarket(b.market), b.id, Number(b.budget ?? 0));
  }

  @Get('stocks/:symbol')
  async stock(@Param('symbol') symbol: string) {
    const s = await this.crew.stances(symbol.toUpperCase());
    return { symbol: symbol.toUpperCase(), asOf: s.asOf, sector: await this.board.sectorOf(s.market, symbol.toUpperCase()), stances: s.stances };
  }

  @Get('quiz')
  quiz(@Query('market') market?: string) {
    return this.crew.quiz(toMarket(market));
  }

  /** 저장하지 않는 계산이라 POST여도 200이다 */
  @Post('quiz')
  @HttpCode(200)
  answer(@Body() b: { market?: string; token: string }) {
    return this.crew.quizAnswer(toMarket(b.market), b.token);
  }

  @Get(':id')
  detail(@Param('id') id: string, @Query('market') market?: string) {
    return this.crew.detail(toMarket(market), id);
  }
}

@Controller('board')
export class BoardController {
  constructor(private readonly service: BoardService) {}

  @Get()
  board(@Query('market') market?: string) {
    return this.service.board(toMarket(market));
  }

  @Get('sector')
  sector(@Query('name') name: string, @Query('market') market?: string) {
    return this.service.sector(toMarket(market), name);
  }
}
