-- AlterTable
ALTER TABLE "simulation" ADD COLUMN     "forecast_id" UUID;

-- CreateTable
CREATE TABLE "index_forecast" (
    "id" UUID NOT NULL,
    "owner_id" TEXT,
    "index" "economic_index" NOT NULL,
    "name" TEXT NOT NULL,
    "survey_date" DATE,
    "survey_end_date" DATE,
    "revision" INTEGER NOT NULL,
    "values_revision" INTEGER NOT NULL,
    "values_revision_published_through" DATE,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "index_forecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "index_forecast_step" (
    "forecast_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "index_forecast_step_pkey" PRIMARY KEY ("forecast_id","start_date")
);

-- CreateIndex
CREATE INDEX "index_forecast_owner_id_idx" ON "index_forecast"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "index_forecast_market_key" ON "index_forecast"("index") WHERE ("owner_id" IS NULL);

-- CreateIndex
CREATE INDEX "simulation_forecast_id_idx" ON "simulation"("forecast_id");

-- AddForeignKey
ALTER TABLE "simulation" ADD CONSTRAINT "simulation_forecast_id_fkey" FOREIGN KEY ("forecast_id") REFERENCES "index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "index_forecast_step" ADD CONSTRAINT "index_forecast_step_forecast_id_fkey" FOREIGN KEY ("forecast_id") REFERENCES "index_forecast"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Prisma generates no data changes, so the three statements below are written by
-- hand.

-- The market's forecast of each index, also of those without a survey or a curve
-- yet, because a simulation on the market always refers to it and no use case
-- creates one.
INSERT INTO "index_forecast" ("id", "owner_id", "index", "name", "survey_date", "survey_end_date", "revision", "values_revision",
  "values_revision_published_through", "updated_at")
SELECT gen_random_uuid(), NULL, i."index", 'Do mercado', c."forecast_survey_date",
  (SELECT max(f."end_date") FROM "curve_forecast_interval" f WHERE f."curve_id" = c."id"), 1, 1,
  (SELECT max(v."end_date") FROM "curve_interval" v WHERE v."curve_id" = c."id"), CURRENT_TIMESTAMP
FROM unnest(enum_range(NULL::"economic_index")) AS i("index")
LEFT JOIN "curve" c ON c."owner_id" IS NULL AND c."deleted_at" IS NULL AND c."index" = i."index" AND c."name" = i."index"::text;

-- What the last survey expected. Without it the market's forecast would be empty
-- until the next import.
INSERT INTO "index_forecast_step" ("forecast_id", "start_date", "value")
SELECT m."id", f."start_date", f."value"
FROM "index_forecast" m
JOIN "curve" c ON c."owner_id" IS NULL AND c."deleted_at" IS NULL AND c."index" = m."index" AND c."name" = m."index"::text
JOIN "curve_forecast_interval" f ON f."curve_id" = c."id";

-- Simulations on the market now refer to its forecast. Those on users' curves do
-- not change.
UPDATE "simulation" s SET "forecast_id" = m."id", "curve_id" = NULL
FROM "curve" c JOIN "index_forecast" m ON m."index" = c."index"
WHERE s."curve_id" = c."id" AND c."owner_id" IS NULL AND c."deleted_at" IS NULL AND c."name" = c."index"::text;
