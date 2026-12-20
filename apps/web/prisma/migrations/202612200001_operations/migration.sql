ALTER TABLE "Shop" ADD COLUMN "pulseRules" JSONB, ADD COLUMN "pulseData" JSONB, ADD COLUMN "pulseNext" TIMESTAMP(3);
CREATE INDEX "Shop_pulseNext_idx" ON "Shop"("pulseNext");
ALTER TABLE "ContentTask" ADD COLUMN "followUp" JSONB;
