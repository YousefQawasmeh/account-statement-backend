import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * For: account-statement-backend, branch muse/check-amount-decimal
 * (based on feature/system-core-enhancements-AI)
 * What it does:
 *   1. "user"."total" (float)  -> renamed to "balance", type numeric(12,2)
 *   2. "record"."amount" (float) -> type numeric(12,2)
 * It deliberately does NOT touch "check"."amount" — that column has its
 * own separate migration (1796225555000-CheckAmountDecimal.ts) on this
 * same branch, and it runs after this one.
 *
 * BEFORE running this, on a COPY of the database first:
 *   - pg_dump backup
 *   - confirm the table/column names below match the entities
 *   - verify balances after running:
 *     SELECT "userId", SUM(amount) FROM "record" GROUP BY "userId";
 *     and compare with "user"."balance"
 *   - run: npm run build && npm run migration:run
 *
 * Migration setup (migrations glob in dataSource.ts + npm scripts) is
 * already on this branch. This file was a local draft prepared
 * 2026-11-26 and has NOT been run on any real database yet.
 */
export class DecimalBalance1795702862000 implements MigrationInterface {
    name = "DecimalBalance1795702862000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Rename first so the existing values are preserved.
        //    Do NOT let synchronize drop "total" and create an empty "balance".
        await queryRunner.query(
            `ALTER TABLE "user" RENAME COLUMN "total" TO "balance"`,
        );

        // 2. Convert both money columns to decimal(12,2), rounding to 2 places.
        await queryRunner.query(
            `ALTER TABLE "user" ALTER COLUMN "balance" TYPE numeric(12,2) USING "balance"::numeric(12,2)`,
        );
        await queryRunner.query(
            `ALTER TABLE "record" ALTER COLUMN "amount" TYPE numeric(12,2) USING "amount"::numeric(12,2)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Reverse of up(). Note: values already rounded to 2 decimals stay
        // rounded — down() restores the old types/names, not lost precision.
        await queryRunner.query(
            `ALTER TABLE "record" ALTER COLUMN "amount" TYPE double precision USING "amount"::double precision`,
        );
        await queryRunner.query(
            `ALTER TABLE "user" ALTER COLUMN "balance" TYPE double precision USING "balance"::double precision`,
        );
        await queryRunner.query(
            `ALTER TABLE "user" RENAME COLUMN "balance" TO "total"`,
        );
    }
}
