import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Check amount to decimal(12,2) — same money precision as Record.amount
 * and User.balance on feature/system-core-enhancements-AI.
 *
 * BEFORE running this, on a COPY of the database first:
 *   - pg_dump backup
 *   - confirm the current type of "check"."amount" (expected integer or
 *     double precision) via information_schema.columns
 *   - run: npm run build && npm run migration:run
 *
 * down() restores double precision (values already rounded to 2 decimals
 * stay rounded — it restores the type, not lost precision).
 */
export class CheckAmountDecimal1796225555000 implements MigrationInterface {
    name = "CheckAmountDecimal1796225555000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "check" ALTER COLUMN "amount" TYPE numeric(12,2) USING "amount"::numeric(12,2)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "check" ALTER COLUMN "amount" TYPE double precision USING "amount"::double precision`,
        );
    }
}
