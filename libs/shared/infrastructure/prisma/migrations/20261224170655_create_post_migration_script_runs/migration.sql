-- CreateTable
CREATE TABLE "post_migration_script_runs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "finished_at" TIMESTAMPTZ(3),
    "output" JSONB,

    CONSTRAINT "post_migration_script_runs_pkey" PRIMARY KEY ("id")
);
