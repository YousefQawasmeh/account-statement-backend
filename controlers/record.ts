import dataSource from '../db/dataSource.js';
import { Record } from '../db/entity/Record.js';
import { User } from '../db/entity/User.js';
import { RecordType } from '../db/entity/RecordType.js';
import { Check } from '../db/entity/Check.js';
import { Bank } from '../db/entity/Bank.js';
import { Image } from '../db/entity/Image.js';

export interface CreateRecordDTO {
    user?: string | { id: string };
    userId?: string;
    type?: number | { id: number };
    typeId?: number;
    amount: number | string;
    date: Date | string;
    notes?: string;
    checks?: any[];
}

export interface UpdateRecordDTO {
    amount?: number | string;
    date?: Date | string;
    notes?: string;
}

export const createRecord = async (data: CreateRecordDTO, files?: any) => {
    const userId = data.userId || (typeof data.user === 'object' ? data.user.id : data.user);
    if (!userId) {
        throw new Error("Missing user!");
    }

    const typeId = Number(data.typeId || (typeof data.type === 'object' ? data.type.id : data.type));
    if (isNaN(typeId)) {
        throw new Error("Missing record type!");
    }

    const amount = Number(data.amount);
    if (isNaN(amount)) {
        throw new Error("Missing amount!");
    }

    if (!data.date) {
        throw new Error("Missing date!");
    }

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        const user = await queryRunner.manager.findOne(User, {
            where: { id: userId },
            lock: { mode: "pessimistic_write" }
        });

        if (!user) {
            throw new Error("User not found!");
        }

        const recordType = await queryRunner.manager.findOne(RecordType, {
            where: { id: typeId }
        });

        if (!recordType) {
            throw new Error("RecordType not found!");
        }

        const newBalance = Number(user.balance ?? user.total ?? 0) + Number(amount);

        const recordImages: Image[] = [];
        const checksImages: Image[][] = [];
        const filesList: any[] = Array.isArray(files)
            ? files
            : (files && typeof files === 'object' ? (Object.values(files) as any).flat() : []);
        filesList.forEach((file: any) => {
            const image = new Image();
            image.name = file?.filename;
            image.path = file?.path;
            image.updatedAt = new Date();
            if (file.fieldname.startsWith('images[')) {
                recordImages.push(image);
            } else if (file.fieldname.startsWith('checks[')) {
                const checkNo = file.fieldname.match(/\[(\d+)\]/)?.[1];
                if (checkNo !== undefined) {
                    const index = Number(checkNo);
                    if (!checksImages[index]) {
                        checksImages[index] = [];
                    }
                    checksImages[index].push(image);
                }
            }
        });

        const checksList = Array.isArray(data.checks) ? data.checks : (typeof data.checks === 'string' ? JSON.parse(data.checks) : []);
        const checks: Check[] = [];

        for (let i = 0; i < checksList.length; i++) {
            const checkDetails = checksList[i];
            if (checkDetails.id) {
                const existingCheck = await queryRunner.manager.findOne(Check, {
                    where: { id: checkDetails.id, available: true }
                });
                if (!existingCheck) {
                    throw new Error("Check not found or not available!");
                }
                existingCheck.available = false;
                await queryRunner.manager.save(Check, existingCheck);
                checks.push(existingCheck);
            } else {
                if (!Number(checkDetails.amount)) {
                    throw new Error(`Missing check [${i + 1}] amount!`);
                }
                if (!checkDetails.currency) {
                    throw new Error(`Missing check [${i + 1}] currency!`);
                }
                if (!Number(checkDetails.bankId)) {
                    throw new Error(`Missing check [${i + 1}] bankId!`);
                }
                if (!checkDetails.dueDate) {
                    throw new Error(`Missing check [${i + 1}] dueDate!`);
                }

                const bank = await queryRunner.manager.findOne(Bank, {
                    where: { id: Number(checkDetails.bankId) }
                });
                if (!bank) {
                    throw new Error("Bank not found!");
                }

                const check = new Check();
                check.amount = Number(checkDetails.amount);
                check.checkNumber = checkDetails.checkNumber;
                check.bank = bank;
                check.available = checkDetails.available !== false;
                check.dueDate = checkDetails.dueDate;
                check.notes = checkDetails.notes;
                check.currency = checkDetails.currency;
                checks.push(check);
            }
        }

        const newRecord = new Record();
        newRecord.amount = amount;
        newRecord.date = new Date(data.date);
        newRecord.notes = data.notes || '';
        newRecord.type = recordType;
        newRecord.user = user;

        const savedRecord = await queryRunner.manager.save(Record, newRecord);

        for (let index = 0; index < checks.length; index++) {
            const check = checks[index];
            if (check.available) {
                check.fromRecord = savedRecord;
            } else {
                check.available = false;
                check.toRecord = savedRecord;
            }
            const savedCheck = await queryRunner.manager.save(Check, check);

            for (const image of checksImages[index] || []) {
                image.check = savedCheck;
                await queryRunner.manager.save(Image, image);
            }
        }

        for (const image of recordImages) {
            image.record = savedRecord;
            await queryRunner.manager.save(Image, image);
        }

        user.balance = newBalance;
        user.total = newBalance;
        await queryRunner.manager.save(User, user);

        await queryRunner.commitTransaction();

        const responseRecord = {
            ...savedRecord,
            checks: checks.map((check, index) => ({
                id: check.id,
                amount: check.amount,
                checkNumber: check.checkNumber,
                bank: check.bank,
                available: check.available,
                images: checksImages[index]?.map(image => image.name)
            }))
        };

        return {
            ...responseRecord,
            record: savedRecord,
            user,
            responseRecord
        };
    } catch (error) {
        await queryRunner.rollbackTransaction();
        throw error;
    } finally {
        await queryRunner.release();
    }
};

export const updateRecord = async (id: string, data: UpdateRecordDTO) => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        const record = await queryRunner.manager.findOne(Record, {
            where: { id },
            relations: ['user']
        });

        if (!record) {
            throw new Error("Record not found!");
        }

        if (record.deletedAt !== null) {
            throw new Error("It's not accepted to update a deleted record!");
        }

        const user = await queryRunner.manager.findOne(User, {
            where: { id: record.user.id },
            lock: { mode: "pessimistic_write" }
        });

        if (!user) {
            throw new Error("User not found!");
        }

        if (data.amount !== undefined) {
            const newAmount = Number(data.amount);
            if (isNaN(newAmount)) {
                throw new Error("Amount must be a number!");
            }
            const oldAmount = Number(record.amount);
            const amountDiff = newAmount - oldAmount;
            const newBalance = Number(user.balance ?? user.total ?? 0) + amountDiff;

            user.balance = newBalance;
            user.total = newBalance;
            await queryRunner.manager.save(User, user);

            record.amount = newAmount;
        }

        if (data.date !== undefined) {
            record.date = new Date(data.date);
        }

        if (data.notes !== undefined) {
            record.notes = data.notes;
        }

        record.updatedAt = new Date();
        const updatedRecord = await queryRunner.manager.save(Record, record);

        await queryRunner.commitTransaction();

        return {
            updatedRecord,
            record: updatedRecord,
            user
        };
    } catch (error) {
        await queryRunner.rollbackTransaction();
        throw error;
    } finally {
        await queryRunner.release();
    }
};

export const deleteRecord = async (id: string, notes?: string) => {
    if (!notes) {
        throw new Error("Missing notes!");
    }

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        const record = await queryRunner.manager.findOne(Record, {
            where: { id },
            relations: ['user']
        });

        if (!record) {
            throw new Error("Record not found!");
        }

        if (record.deletedAt !== null) {
            throw new Error("Record already deleted!");
        }

        const user = await queryRunner.manager.findOne(User, {
            where: { id: record.user.id },
            lock: { mode: "pessimistic_write" }
        });

        if (!user) {
            throw new Error("User not found!");
        }

        const recordChecksNotAvailable = await queryRunner.manager.find(Check, {
            where: { available: false, fromRecord: { id: record.id } }
        });
        if (recordChecksNotAvailable.length > 0) {
            throw new Error("It's not accepted to delete a record with checks already assigned to another record");
        }

        const newBalance = Number(user.balance ?? user.total ?? 0) - Number(record.amount);
        user.balance = newBalance;
        user.total = newBalance;
        await queryRunner.manager.save(User, user);

        await queryRunner.manager
            .createQueryBuilder()
            .update(Check)
            .set({ toRecord: undefined })
            .where("toRecordId = :recordId", { recordId: record.id })
            .execute();

        await queryRunner.manager
            .createQueryBuilder()
            .update(Check)
            .set({ deletedAt: new Date(), available: false })
            .where("fromRecordId = :recordId AND toRecordId IS NULL", { recordId: record.id })
            .execute();

        record.deletedAt = new Date();
        record.notes = (record.notes ? record.notes + " ::: " : "") + notes;
        await queryRunner.manager.save(Record, record);

        await queryRunner.commitTransaction();

        return {
            record,
            user
        };
    } catch (error) {
        await queryRunner.rollbackTransaction();
        throw error;
    } finally {
        await queryRunner.release();
    }
};

export default { createRecord, updateRecord, deleteRecord };
