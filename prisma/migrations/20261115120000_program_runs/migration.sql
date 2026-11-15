-- CR-0027 (MIG-RUNS): timed program periods and their reports. Additive and backward-compatible: one new table, no
-- existing column or row changes. An ongoing program has no row here and works exactly as before.

-- CreateTable
CREATE TABLE "ProgramRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "programId" TEXT,
    "programName" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "originalEndDate" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "finishedAt" TIMESTAMP(3),
    "plan" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgramRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProgramRun_userId_status_idx" ON "ProgramRun"("userId", "status");

-- CreateIndex
CREATE INDEX "ProgramRun_programId_idx" ON "ProgramRun"("programId");

-- AddForeignKey
ALTER TABLE "ProgramRun" ADD CONSTRAINT "ProgramRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgramRun" ADD CONSTRAINT "ProgramRun_programId_fkey" FOREIGN KEY ("programId") REFERENCES "WorkoutProgram"("id") ON DELETE SET NULL ON UPDATE CASCADE;
