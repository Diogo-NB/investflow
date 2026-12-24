-- Prisma generated the table changes. Written by hand: their order, the locks,
-- the copy, and the check, because Prisma cannot copy rows. The file runs as one
-- transaction, so a failure leaves the daily balances as they were.

-- Takes at once every lock the steps below need, since taking them in turns
-- could deadlock with a calculation being saved, which reads these tables in
-- this order and then writes them. One already under way finishes first.
LOCK TABLE "simulation_result", "simulation_result_balance" IN ACCESS EXCLUSIVE MODE;

-- CreateTable
CREATE TABLE "simulation_result_monthly_balance" (
    "simulation_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "business_days" INTEGER NOT NULL,
    "closing_gross_balance" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "simulation_result_monthly_balance_pkey" PRIMARY KEY ("simulation_id","month")
);

INSERT INTO "simulation_result_monthly_balance" ("simulation_id", "month", "business_days", "closing_gross_balance")
SELECT
    "simulation_id",
    -- As a timestamp: from a date, the result would depend on the time zone.
    date_trunc('month', "date"::timestamp)::date,
    count(*),
    (array_agg("gross_balance" ORDER BY "date" DESC))[1]
FROM "simulation_result_balance"
GROUP BY 1, 2;

-- The days cannot be recovered once dropped, and the application refuses to read
-- a result whose months do not match it.
DO $$
DECLARE
    "mismatched" BIGINT;
BEGIN
    SELECT count(*) INTO "mismatched"
    FROM "simulation_result" "result"
    LEFT JOIN (
        SELECT
            "simulation_id",
            sum("business_days") AS "business_days",
            max("month") AS "last_month",
            (array_agg("closing_gross_balance" ORDER BY "month" DESC))[1] AS "final_gross_balance"
        FROM "simulation_result_monthly_balance"
        GROUP BY 1
    ) "months" USING ("simulation_id")
    WHERE "months"."business_days" IS DISTINCT FROM "result"."business_days"
        OR "months"."last_month" IS DISTINCT FROM date_trunc('month', "result"."maturity_date"::timestamp)::date
        OR "months"."final_gross_balance" IS DISTINCT FROM "result"."gross_balance";

    IF "mismatched" > 0 THEN
        RAISE EXCEPTION '% simulation result(s) do not match the months copied from their days', "mismatched";
    END IF;
END $$;

-- AddForeignKey
ALTER TABLE "simulation_result_monthly_balance" ADD CONSTRAINT "simulation_result_monthly_balance_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "simulation_result"("simulation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- DropTable
DROP TABLE "simulation_result_balance";
