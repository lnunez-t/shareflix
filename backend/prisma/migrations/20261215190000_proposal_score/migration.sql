-- DropIndex
DROP INDEX "Proposal_groupId_status_idx";

-- AlterTable
ALTER TABLE "Proposal" ADD COLUMN     "score" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Proposal_groupId_status_score_idx" ON "Proposal"("groupId", "status", "score");


-- Score des propositions existantes
UPDATE "Proposal" p
SET "score" = COALESCE((SELECT SUM(v."value") FROM "Vote" v WHERE v."proposalId" = p."id"), 0);
