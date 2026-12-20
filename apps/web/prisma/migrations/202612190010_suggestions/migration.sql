ALTER TABLE "ContentTask" ADD COLUMN "suggestionUrl" TEXT;
CREATE UNIQUE INDEX "ContentTask_shopId_suggestionUrl_key" ON "ContentTask"("shopId", "suggestionUrl");
