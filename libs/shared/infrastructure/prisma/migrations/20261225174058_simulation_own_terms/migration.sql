-- The release starts with an empty database because the old terms are dropped.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "offer") OR EXISTS (SELECT 1 FROM "simulation") THEN
    RAISE EXCEPTION 'The database must be emptied before this version: it still has offers or simulations';
  END IF;
END $$;

/*
  Warnings:

  - You are about to drop the column `based_on_offer_id` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `issuer_name` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `maturity_date` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `rate_value` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `redemption_type` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `remuneration_type` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `scope` on the `offer` table. All the data in the column will be lost.
  - You are about to drop the column `title_type` on the `offer` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "offer" DROP CONSTRAINT "offer_based_on_offer_id_fkey";

-- AlterTable
ALTER TABLE "offer" DROP COLUMN "based_on_offer_id",
DROP COLUMN "issuer_name",
DROP COLUMN "maturity_date",
DROP COLUMN "rate_value",
DROP COLUMN "redemption_type",
DROP COLUMN "remuneration_type",
DROP COLUMN "scope",
DROP COLUMN "title_type";

-- AlterTable
ALTER TABLE "simulation" ADD COLUMN     "based_on_offer_id" UUID,
ALTER COLUMN "offer_id" DROP NOT NULL;

-- DropEnum
DROP TYPE "offer_scope";

-- CreateTable
CREATE TABLE "title_terms" (
    "holder_id" UUID NOT NULL,
    "offer_id" UUID,
    "simulation_id" UUID,
    "title_type" "investment_title_type" NOT NULL,
    "issuer_name" TEXT,
    "maturity_date" DATE NOT NULL,
    "redemption_type" "investment_redemption_type" NOT NULL,
    "remuneration_type" "investment_remuneration_type" NOT NULL,
    "rate_value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "title_terms_pkey" PRIMARY KEY ("holder_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "title_terms_offer_id_key" ON "title_terms"("offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "title_terms_simulation_id_key" ON "title_terms"("simulation_id");

-- AddForeignKey
ALTER TABLE "title_terms" ADD CONSTRAINT "title_terms_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offer"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "title_terms" ADD CONSTRAINT "title_terms_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "simulation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "simulation" ADD CONSTRAINT "simulation_based_on_offer_id_fkey" FOREIGN KEY ("based_on_offer_id") REFERENCES "offer"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Prisma cannot declare that the key belongs to exactly one holder.
ALTER TABLE "title_terms" ADD CONSTRAINT "title_terms_one_holder_check"
CHECK (num_nonnulls("offer_id", "simulation_id") = 1 AND "holder_id" = COALESCE("offer_id", "simulation_id"));
