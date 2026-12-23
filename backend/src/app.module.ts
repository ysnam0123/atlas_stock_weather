import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AiController } from './ai/ai.controller.js';
import { AiService } from './ai/ai.service.js';
import { AppService } from './app.service.js';
import { BoardService } from './crew/board.service.js';
import { BoardController, CrewController } from './crew/crew.controller.js';
import { HomeController } from './home/home.controller.js';
import { HomeService } from './home/home.service.js';
import { JobsModule } from './jobs/jobs.module.js';
import { MyController } from './my/my.controller.js';
import { MyService } from './my/my.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QuotesController } from './quotes/quotes.controller.js';
import { QuotesService } from './quotes/quotes.service.js';
import { RunsController } from './runs/runs.controller.js';
import { SectorsController } from './sectors/sectors.controller.js';
import { SectorsService } from './sectors/sectors.service.js';
import { StockReportController } from './stock/stock-report.controller.js';
import { StockReportService } from './stock/stock-report.service.js';

@Module({
  imports: [PrismaModule, JobsModule],
  controllers: [AiController, AppController, BoardController, CrewController, HomeController, MyController, QuotesController, RunsController, SectorsController, StockReportController],
  providers: [AiService, AppService, BoardService, HomeService, MyService, QuotesService, SectorsService, StockReportService],
})
export class AppModule {}
