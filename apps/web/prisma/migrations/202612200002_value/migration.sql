ALTER TABLE "CatalogPage" ADD COLUMN "articleLinks" JSONB;
CREATE TABLE "ArticleInvestment" (
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "origin" TEXT NOT NULL, "gid" TEXT NOT NULL, "budget" JSONB NOT NULL,
  PRIMARY KEY ("shopId","origin","gid")
);
CREATE TABLE "JourneyReport" (
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "origin" TEXT NOT NULL, "start" TEXT NOT NULL, "end" TEXT NOT NULL,
  "summary" JSONB NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("shopId","origin","start","end")
);
CREATE INDEX "Probe_capturedAt_idx" ON "Probe"("capturedAt");
