-- CreateTable
CREATE TABLE "Watch" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "byDomain" BOOLEAN NOT NULL,
    "channels" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextRun" TIMESTAMP(3),
    "scheduledFor" TIMESTAMP(3),
    "leaseUntil" TIMESTAMP(3),

    CONSTRAINT "Watch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Probe" (
    "id" TEXT NOT NULL,
    "watchId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "links" TEXT[],
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Probe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Watch_shopId_createdAt_idx" ON "Watch"("shopId", "createdAt");

-- CreateIndex
CREATE INDEX "Watch_nextRun_idx" ON "Watch"("nextRun");

-- CreateIndex
CREATE INDEX "Probe_watchId_capturedAt_idx" ON "Probe"("watchId", "capturedAt");

-- CreateIndex
CREATE INDEX "Probe_createdAt_idx" ON "Probe"("createdAt");

-- AddForeignKey
ALTER TABLE "Watch" ADD CONSTRAINT "Watch_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Probe" ADD CONSTRAINT "Probe_watchId_fkey" FOREIGN KEY ("watchId") REFERENCES "Watch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

