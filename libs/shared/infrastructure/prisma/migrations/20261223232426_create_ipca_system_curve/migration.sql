-- Written by hand: Prisma generates no data changes. The import only updates a
-- curve that exists, and a curve needs an interval, so this creates the IPCA
-- system curve with its first month, January 2023 (0.53%). The first import
-- brings the later ones. No CurveCreated event is recorded; nothing consumes it.
WITH "created" AS (
  INSERT INTO "curve" ("id", "owner_id", "index", "name", "description", "revision", "values_revision", "updated_at")
  SELECT
    gen_random_uuid(),
    NULL,
    'IPCA',
    'IPCA',
    'Variação mensal do IPCA desde janeiro de 2023, publicada pelo Banco Central (série SGS 433). Depois do último mês, a última variação é mantida.',
    1,
    1,
    CURRENT_TIMESTAMP
  WHERE NOT EXISTS (
    SELECT 1
    FROM "curve"
    WHERE "owner_id" IS NULL AND "index" = 'IPCA' AND "name" = 'IPCA' AND "deleted_at" IS NULL
  )
  RETURNING "id"
)
INSERT INTO "curve_interval" ("curve_id", "start_date", "end_date", "value")
SELECT "id", DATE '2023-01-01', DATE '2023-01-31', 0.0053
FROM "created";
