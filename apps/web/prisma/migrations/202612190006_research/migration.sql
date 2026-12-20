-- AlterTable
ALTER TABLE "Shop" ADD COLUMN     "researchDomains" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "serpUsage" TIMESTAMP(3)[] DEFAULT ARRAY[]::TIMESTAMP(3)[];

-- CreateTable
CREATE TABLE "ResearchTerm" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResearchTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SerpSnapshot" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload" JSONB NOT NULL,

    CONSTRAINT "SerpSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResearchTerm_shopId_keyword_market_device_key" ON "ResearchTerm"("shopId", "keyword", "market", "device");

-- CreateIndex
CREATE INDEX "SerpSnapshot_termId_capturedAt_idx" ON "SerpSnapshot"("termId", "capturedAt");

-- AddForeignKey
ALTER TABLE "ResearchTerm" ADD CONSTRAINT "ResearchTerm_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SerpSnapshot" ADD CONSTRAINT "SerpSnapshot_termId_fkey" FOREIGN KEY ("termId") REFERENCES "ResearchTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

