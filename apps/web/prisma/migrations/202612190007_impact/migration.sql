-- AlterTable
ALTER TABLE "CatalogPage" ADD COLUMN     "publishedAt" TEXT;

-- CreateTable
CREATE TABLE "ArticleChange" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "note" TEXT NOT NULL,

    CONSTRAINT "ArticleChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArticleChange_shopId_gid_day_key" ON "ArticleChange"("shopId", "gid", "day");

-- AddForeignKey
ALTER TABLE "ArticleChange" ADD CONSTRAINT "ArticleChange_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

