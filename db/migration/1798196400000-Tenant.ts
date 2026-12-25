import { MigrationInterface, QueryRunner } from "typeorm";

export class Tenant1798196400000 implements MigrationInterface {
    name = 'Tenant1798196400000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "tenant" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_tenant" PRIMARY KEY ("id"))`);
        await queryRunner.query(`INSERT INTO "tenant" ("id", "name") VALUES (1, 'المحل الرئيسي') ON CONFLICT ("id") DO NOTHING`);
        await queryRunner.query(`SELECT setval(pg_get_serial_sequence('"tenant"', 'id'), GREATEST((SELECT MAX("id") FROM "tenant"), 1))`);
        const tables = ['user', 'record', 'check', 'bank', 'reminder', 'image', 'user_type', 'record_type', 'employee'];
        for (const table of tables) {
            await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "tenantId" integer NOT NULL DEFAULT 1`);
            await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_tenant" ON "${table}" ("tenantId")`);
        }
        // cardId and username become unique per tenant instead of globally
        await queryRunner.query(`ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "UQ_97672ac88f789774dd47f7c8be3"`);
        await queryRunner.query(`DO $$ DECLARE c record; BEGIN FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = '"user"'::regclass AND contype = 'u' LOOP EXECUTE 'ALTER TABLE "user" DROP CONSTRAINT ' || quote_ident(c.conname); END LOOP; END $$`);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_tenant_card" ON "user" ("tenantId", "cardId")`);
        await queryRunner.query(`DO $$ DECLARE c record; BEGIN FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = '"employee"'::regclass AND contype = 'u' LOOP EXECUTE 'ALTER TABLE "employee" DROP CONSTRAINT ' || quote_ident(c.conname); END LOOP; END $$`);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_employee_tenant_username" ON "employee" ("tenantId", "username")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "UQ_employee_tenant_username"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "UQ_user_tenant_card"`);
        const tables = ['user', 'record', 'check', 'bank', 'reminder', 'image', 'user_type', 'record_type', 'employee'];
        for (const table of tables) {
            await queryRunner.query(`DROP INDEX IF EXISTS "IDX_${table}_tenant"`);
            await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "tenantId"`);
        }
        await queryRunner.query(`DROP TABLE IF EXISTS "tenant"`);
    }
}
