-- AlterTable
ALTER TABLE "ai_positions" ADD COLUMN     "initialShares" INTEGER,
ADD COLUMN     "partialPnl" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "partials" JSONB;

-- AlterTable
ALTER TABLE "ai_signals" ADD COLUMN     "limitPrice" DOUBLE PRECISION;
