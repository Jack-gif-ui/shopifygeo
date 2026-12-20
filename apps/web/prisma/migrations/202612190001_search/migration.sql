BEGIN;
ALTER TABLE "Shop" ADD COLUMN "googleBox" TEXT, ADD COLUMN "googleSite" TEXT;
ALTER TABLE "SearchReport" ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'overall';
ALTER TABLE "SearchReport" DROP CONSTRAINT "SearchReport_pkey",
ADD PRIMARY KEY ("shopId","start","end","scope");
COMMIT;
