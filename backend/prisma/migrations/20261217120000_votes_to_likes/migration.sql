-- Passage des votes (+1 / -1) aux likes : un vote « contre » ou nul n'est pas un like.
DELETE FROM "Vote" WHERE "value" <= 0;

ALTER TABLE "Vote" DROP COLUMN "value";

-- Le score devient le nombre de likes.
UPDATE "Proposal" p
SET "score" = (SELECT COUNT(*) FROM "Vote" v WHERE v."proposalId" = p."id");
