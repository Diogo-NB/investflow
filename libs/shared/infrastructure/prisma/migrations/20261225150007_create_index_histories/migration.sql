-- CreateTable
CREATE TABLE "index_history" (
    "id" UUID NOT NULL,
    "index" "economic_index" NOT NULL,
    "revision" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "index_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "index_history_interval" (
    "history_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "value" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "index_history_interval_pkey" PRIMARY KEY ("history_id","start_date")
);

-- CreateIndex
CREATE UNIQUE INDEX "index_history_index_key" ON "index_history"("index");

-- AddForeignKey
ALTER TABLE "index_history_interval" ADD CONSTRAINT "index_history_interval_history_id_fkey" FOREIGN KEY ("history_id") REFERENCES "index_history"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Prisma generates no data changes, so the statements below are written by hand.

-- This version starts with an empty database: nothing is converted, and the
-- importer refuses dates already stored, which the new histories would then lack.
-- The exception undoes the whole file, the tables above included.
DO $$
DECLARE found text;
BEGIN
  SELECT string_agg(kept."rows", ', ') INTO found
  FROM (
    SELECT 'simulations' AS "rows" WHERE EXISTS (SELECT 1 FROM "simulation")
    UNION ALL SELECT 'offers' WHERE EXISTS (SELECT 1 FROM "offer")
    UNION ALL SELECT 'users'' curves' WHERE EXISTS (SELECT 1 FROM "curve" WHERE "owner_id" IS NOT NULL)
    UNION ALL SELECT 'published index values' WHERE EXISTS (SELECT 1 FROM "published_index_value")
  ) AS kept;
  IF found IS NOT NULL THEN
    RAISE EXCEPTION 'The database must be emptied before this version: it still has %', found;
  END IF;
END $$;

-- An import only extends a history that exists, and a history has at least one
-- value, so each starts with its first. The imports bring the later ones.
WITH "first_value" ("index", "start_date", "end_date", "value") AS (
  VALUES
    ('CDI'::"economic_index", DATE '2024-01-02', DATE '2024-01-02', 0.1165),
    ('SELIC'::"economic_index", DATE '2024-01-02', DATE '2024-01-02', 0.1165),
    ('IPCA'::"economic_index", DATE '2023-01-01', DATE '2023-01-31', 0.0053)
), "created" AS (
  INSERT INTO "index_history" ("id", "index", "revision", "updated_at")
  SELECT gen_random_uuid(), "index", 1, CURRENT_TIMESTAMP
  FROM "first_value"
  RETURNING "id", "index"
)
INSERT INTO "index_history_interval" ("history_id", "start_date", "end_date", "value")
SELECT c."id", f."start_date", f."end_date", f."value"
FROM "created" c JOIN "first_value" f ON f."index" = c."index";

-- The next migration makes this column required. The market's forecasts were
-- created without it for an index with no published values.
UPDATE "index_forecast" m SET "values_revision_published_through" = i."end_date"
FROM "index_history" h JOIN "index_history_interval" i ON i."history_id" = h."id"
WHERE m."owner_id" IS NULL AND h."index" = m."index";
