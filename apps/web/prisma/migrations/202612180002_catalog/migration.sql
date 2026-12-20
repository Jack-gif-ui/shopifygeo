-- AlterTable
ALTER TABLE "Shop" ADD COLUMN     "catalogAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CatalogPage" (
    "shopId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "aliases" TEXT[],
    "availability" TEXT NOT NULL,
    "metaTitle" TEXT NOT NULL,
    "metaDescription" TEXT NOT NULL,
    "textLength" INTEGER NOT NULL,
    "excerpt" TEXT NOT NULL,
    "imageAlt" TEXT,
    "sourceUpdatedAt" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CatalogPage_pkey" PRIMARY KEY ("shopId","gid")
);

-- CreateTable
CREATE TABLE "Observation" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "cited" BOOLEAN NOT NULL,
    "proof" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchReport" (
    "shopId" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "rows" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchReport_pkey" PRIMARY KEY ("shopId","start","end")
);

-- CreateIndex
CREATE INDEX "CatalogPage_shopId_active_idx" ON "CatalogPage"("shopId", "active");

-- CreateIndex
CREATE INDEX "Observation_shopId_gid_idx" ON "Observation"("shopId", "gid");

-- AddForeignKey
ALTER TABLE "CatalogPage" ADD CONSTRAINT "CatalogPage_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchReport" ADD CONSTRAINT "SearchReport_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

