-- AlterTable
ALTER TABLE "Shop" ADD COLUMN     "analyticsLabel" TEXT,
ADD COLUMN     "analyticsProperty" TEXT,
ADD COLUMN     "googleAccount" TEXT,
ADD COLUMN     "trafficLease" TIMESTAMP(3),
ADD COLUMN     "trafficNext" TIMESTAMP(3),
ADD COLUMN     "trafficStatus" JSONB;

-- CreateTable
CREATE TABLE "TrafficDay" (
    "shopId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "property" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrafficDay_pkey" PRIMARY KEY ("shopId","kind","property","day")
);

-- CreateIndex
CREATE INDEX "Shop_trafficNext_idx" ON "Shop"("trafficNext");

-- AddForeignKey
ALTER TABLE "TrafficDay" ADD CONSTRAINT "TrafficDay_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

