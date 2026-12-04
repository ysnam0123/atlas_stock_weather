-- AlterTable
ALTER TABLE "symbols" ADD COLUMN     "industry" TEXT,
ADD COLUMN     "sector" TEXT;

-- CreateTable
CREATE TABLE "market_stories" (
    "id" TEXT NOT NULL,
    "market" "Market" NOT NULL,
    "tradeDate" DATE NOT NULL,
    "moves" JSONB NOT NULL,
    "story" JSONB,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_stories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "market_stories_market_tradeDate_key" ON "market_stories"("market", "tradeDate");

