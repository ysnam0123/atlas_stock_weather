-- CreateTable
CREATE TABLE "crew_calls" (
    "id" TEXT NOT NULL,
    "market" "Market" NOT NULL,
    "tradeDate" DATE NOT NULL,
    "buys" JSONB NOT NULL,
    "sells" JSONB NOT NULL,
    "note" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crew_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "crew_calls_market_tradeDate_key" ON "crew_calls"("market", "tradeDate");
