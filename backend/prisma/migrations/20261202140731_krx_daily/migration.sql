-- AlterTable
ALTER TABLE "market_snapshots" ADD COLUMN     "advancers" INTEGER,
ADD COLUMN     "decliners" INTEGER,
ADD COLUMN     "universe" INTEGER,
ADD COLUMN     "uptrendSlope" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "kr_daily" (
    "date" DATE NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "open" DOUBLE PRECISION,
    "high" DOUBLE PRECISION,
    "low" DOUBLE PRECISION,
    "close" DOUBLE PRECISION NOT NULL,
    "change" DOUBLE PRECISION,
    "volume" DOUBLE PRECISION NOT NULL,
    "value" DOUBLE PRECISION,
    "marketCap" DOUBLE PRECISION,
    "shares" DOUBLE PRECISION,

    CONSTRAINT "kr_daily_pkey" PRIMARY KEY ("date","symbol")
);

-- CreateTable
CREATE TABLE "krx_days" (
    "date" DATE NOT NULL,
    "rows" INTEGER NOT NULL,
    "fetchedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "krx_days_pkey" PRIMARY KEY ("date")
);

-- CreateIndex
CREATE INDEX "kr_daily_symbol_date_idx" ON "kr_daily"("symbol", "date");
