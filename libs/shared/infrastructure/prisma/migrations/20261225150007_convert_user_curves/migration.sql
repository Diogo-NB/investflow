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

-- Prisma generates no data changes, so every statement below is written by hand.
-- An exception undoes the whole file, the tables above included.

-- 1. What this migration would have to guess stops it.
DO $$
DECLARE found text;
BEGIN
  SELECT string_agg(DISTINCT u."id"::text, ', ') INTO found
  FROM "curve" u
  WHERE u."owner_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "curve" c WHERE c."owner_id" IS NULL AND c."deleted_at" IS NULL
      AND c."index" = u."index" AND c."name" = c."index"::text);
  IF found IS NOT NULL THEN
    RAISE EXCEPTION 'Users'' curves of an index with no published curve: %', found;
  END IF;

  -- The migration before this one left no simulation on a published curve.
  SELECT string_agg(s."id"::text, ', ') INTO found
  FROM "simulation" s JOIN "curve" c ON c."id" = s."curve_id"
  WHERE c."owner_id" IS NULL;
  IF found IS NOT NULL THEN
    RAISE EXCEPTION 'Simulations on a system curve that is not the published one: %', found;
  END IF;
END $$;

-- 2. The published curve of each index becomes its history. Other system curves,
-- which only a local seed creates, are left behind.
INSERT INTO "index_history" ("id", "index", "revision", "created_at", "updated_at")
SELECT "id", "index", "revision", "created_at", CURRENT_TIMESTAMP
FROM "curve"
WHERE "owner_id" IS NULL AND "deleted_at" IS NULL AND "name" = "index"::text;

INSERT INTO "index_history_interval" ("history_id", "start_date", "end_date", "value")
SELECT i."curve_id", i."start_date", i."end_date", i."value"
FROM "curve_interval" i JOIN "index_history" h ON h."id" = i."curve_id";

-- 3. An empty database has no CDI or SELIC curve, and no code creates a history.
-- Each starts with its first value of 2024 (SGS 4389 and 1178); imports continue it.
WITH "created" AS (
  INSERT INTO "index_history" ("id", "index", "revision", "updated_at")
  SELECT gen_random_uuid(), i."index", 1, CURRENT_TIMESTAMP
  FROM unnest(ARRAY['CDI', 'SELIC']::"economic_index"[]) AS i("index")
  WHERE NOT EXISTS (SELECT 1 FROM "index_history" h WHERE h."index" = i."index")
  RETURNING "id"
)
INSERT INTO "index_history_interval" ("history_id", "start_date", "end_date", "value")
SELECT "id", DATE '2024-01-02', DATE '2024-01-02', 0.1165 FROM "created";

UPDATE "index_forecast" f
SET "values_revision_published_through" =
  (SELECT max(i."end_date") FROM "index_history_interval" i WHERE i."history_id" = h."id")
FROM "index_history" h
WHERE h."index" = f."index" AND f."values_revision_published_through" IS NULL;

-- 4. Each user's curve becomes a forecast with its id, owner, name, and deletion.
INSERT INTO "index_forecast" ("id", "owner_id", "index", "name", "revision", "values_revision",
  "values_revision_published_through", "deleted_at", "created_at", "updated_at")
SELECT c."id", c."owner_id", c."index", c."name", 1, 1,
  (SELECT max(i."end_date") FROM "index_history_interval" i WHERE i."history_id" = h."id"),
  c."deleted_at", c."created_at", CURRENT_TIMESTAMP
FROM "curve" c JOIN "index_history" h ON h."index" = c."index"
WHERE c."owner_id" IS NOT NULL;

-- 5. Its steps: the interval in force on the last published date, and every later
-- one. When every later one repeats the value in force, all are dropped: as steps
-- they would make the published rate hold until the first of them. When any
-- differs, all stay: after 10%, 10%, and 9%, dropping the second 10% would make
-- the published rate hold until the 9%.
WITH "own" AS (
  SELECT i."curve_id", i."start_date", i."value",
    i."start_date" <= f."values_revision_published_through" AS "has_started"
  FROM "curve_interval" i
  JOIN "curve" c ON c."id" = i."curve_id" AND c."owner_id" IS NOT NULL
  JOIN "index_forecast" f ON f."id" = c."id"
), "in_force" AS (
  SELECT DISTINCT ON ("curve_id") "curve_id", "start_date", "value"
  FROM "own" WHERE "has_started"
  ORDER BY "curve_id", "start_date" DESC
)
INSERT INTO "index_forecast_step" ("forecast_id", "start_date", "value")
SELECT "curve_id", "start_date", "value" FROM "in_force"
UNION ALL
SELECT o."curve_id", o."start_date", o."value"
FROM "own" o
WHERE NOT o."has_started" AND EXISTS (
  SELECT 1 FROM "own" l LEFT JOIN "in_force" f ON f."curve_id" = l."curve_id"
  WHERE l."curve_id" = o."curve_id" AND NOT l."has_started"
    AND l."value" IS DISTINCT FROM f."value");

-- 6. Its simulations follow it, deleted ones included: they refer to it too.
UPDATE "simulation" SET "forecast_id" = "curve_id", "curve_id" = NULL
WHERE "curve_id" IS NOT NULL;

-- 7. The fingerprint names the forecast's values for every simulation. Without a
-- forecast nothing else changed, so those results stay current. The others are
-- calculated again by the post-migration script.
UPDATE "simulation_result" r
SET "input_fingerprint" = replace(r."input_fingerprint", '|curveValues:null|', '|forecastValues:null|')
FROM "simulation" s WHERE s."id" = r."simulation_id" AND s."forecast_id" IS NULL;

UPDATE "simulation_calculation" k
SET "input_fingerprint" = replace(k."input_fingerprint", '|curveValues:null|', '|forecastValues:null|')
FROM "simulation" s WHERE s."id" = k."simulation_id" AND s."forecast_id" IS NULL;

-- 8. The renamed codes of why a simulation does not calculate.
UPDATE "simulation_calculation"
SET "reason_code" = CASE "reason_code"
  WHEN 'INVESTMENT_CURVE_REQUIRED' THEN 'INVESTMENT_INDEX_FORECAST_REQUIRED'
  WHEN 'INVESTMENT_CURVE_INCOMPATIBLE' THEN 'INVESTMENT_INDEX_FORECAST_INCOMPATIBLE'
  WHEN 'INVESTMENT_CURVE_COVERAGE_MISSING' THEN 'INVESTMENT_INDEX_VALUES_MISSING'
  ELSE 'INDEX_FORECAST_NOT_FOUND'
END
WHERE "reason_code" IN ('INVESTMENT_CURVE_REQUIRED', 'INVESTMENT_CURVE_INCOMPATIBLE',
  'INVESTMENT_CURVE_COVERAGE_MISSING', 'CURVE_NOT_FOUND');

-- 9. Nothing was left out.
DO $$
DECLARE found text;
BEGIN
  SELECT string_agg(c."id"::text, ', ') INTO found
  FROM "curve" c
  WHERE c."owner_id" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "index_forecast_step" p WHERE p."forecast_id" = c."id");
  IF found IS NOT NULL THEN
    RAISE EXCEPTION 'Users'' curves converted to a forecast without steps: %', found;
  END IF;
  IF (SELECT count(*) FROM "index_history") <> cardinality(enum_range(NULL::"economic_index")) THEN
    RAISE EXCEPTION 'An index has no published values';
  END IF;
END $$;
