CREATE TABLE "GscSlice" (
  "shopId" TEXT NOT NULL,
  "property" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "limited" BOOLEAN NOT NULL,
  "payload" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GscSlice_pkey" PRIMARY KEY ("shopId","property","day","kind"),
  CONSTRAINT "GscSlice_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
