import dataSource from '../db/dataSource.js';
import { Record } from '../db/entity/Record.js';
import { User } from '../db/entity/User.js';
import { UserType } from '../db/entity/UserType.js';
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

const getUserWithLock = async (queryRunner: any, userId: string, tenantId = 1): Promise<User | null> => {
    const { raw, entities } = await queryRunner.manager
        .createQueryBuilder(User, "u")
        .setLock("pessimistic_write")
        .where("u.id = :userId AND u.tenantId = :tenantId", { userId, tenantId })
        .getRawAndEntities();

    if (!entities || entities.length === 0) {
        return null;
    }

    const user: User = entities[0];
    const userTypeId = raw[0]?.u_typeId;
    if (userTypeId) {
        const userType = await queryRunner.manager.findOne(UserType, {
            where: { id: userTypeId }
        });
        if (userType) {
            user.type = userType;
        }
    }

    return user;
};

export const createRecord = async (data: CreateRecordDTO, files?: any, tenantId = 1) => {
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
        const user = await getUserWithLock(queryRunner, userId, tenantId);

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
            image.tenantId = tenantId;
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
                    where: { id: checkDetails.id, available: true, tenantId }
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
                check.tenantId = tenantId;
                checks.push(check);
            }
        }

        const newRecord = new Record();
        newRecord.amount = amount;
        newRecord.date = new Date(data.date);
        newRecord.notes = data.notes || '';
        newRecord.type = recordType;
        newRecord.user = user;
        newRecord.tenantId = tenantId;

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

export const updateRecord = async (id: string, data: UpdateRecordDTO, tenantId = 1) => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        const record = await queryRunner.manager.findOne(Record, {
            where: { id, tenantId },
            relations: ['user']
        });

        if (!record) {
            throw new Error("Record not found!");
        }

        if (record.deletedAt !== null) {
            throw new Error("It's not accepted to update a deleted record!");
        }

        const user = await getUserWithLock(queryRunner, record.user.id, tenantId);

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

export const deleteRecord = async (id: string, notes?: string, tenantId = 1) => {
    if (!notes) {
        throw new Error("Missing notes!");
    }

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        const record = await queryRunner.manager.findOne(Record, {
            where: { id, tenantId },
            relations: ['user']
        });

        if (!record) {
            throw new Error("Record not found!");
        }

        if (record.deletedAt !== null) {
            throw new Error("Record already deleted!");
        }

        const user = await getUserWithLock(queryRunner, record.user.id, tenantId);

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

export interface GetRecordsQuery {
    page?: number | string;
    limit?: number | string;
    search?: string;
    user?: any;
    userId?: string;
    cardId?: number | string;
    type?: any;
    typeId?: number | string;
    userType?: any;
    userTypeId?: number | string;
    currency?: string;
    date?: any;
    from?: string;
    to?: string;
    [key: string]: any;
}

export const getRecords = async (query: GetRecordsQuery = {}, tenantId = 1) => {
    const page = Math.max(1, Number(query.page) || 1);
    const noPagination = Number(query.limit) === -1;
    const MAX_LIMIT = 100;
    const limit = noPagination ? 0 : Math.min(MAX_LIMIT, Math.max(1, Number(query.limit) || 20));
    const skip = noPagination ? 0 : (page - 1) * limit;
    const search = query.search ? String(query.search).trim() : '';

    const queryBuilder = dataSource
        .getRepository(Record)
        .createQueryBuilder("record")
        .leftJoinAndSelect("record.user", "user")
        .leftJoinAndSelect("user.type", "userType")
        .leftJoinAndSelect("record.type", "type")
        .leftJoinAndSelect("record.checksFrom", "checksFrom")
        .leftJoinAndSelect("record.checksTo", "checksTo")
        .leftJoinAndSelect("record.images", "images")
        .where("record.tenantId = :tenantId", { tenantId });

    if (search) {
        queryBuilder.andWhere(
            "(user.name ILIKE :search OR user.subName ILIKE :search OR record.notes ILIKE :search OR CAST(user.cardId AS TEXT) ILIKE :search OR CAST(record.id AS TEXT) ILIKE :search OR CAST(record.amount AS TEXT) ILIKE :search OR type.title ILIKE :search OR user.phone ILIKE :search OR user.phone2 ILIKE :search OR user.notes ILIKE :search OR userType.title ILIKE :search)",
            { search: `%${search}%` }
        );
    }

    const userFilter = query.userId || (query.user && typeof query.user === 'object' ? query.user.id : query.user);
    if (userFilter) {
        queryBuilder.andWhere("user.id = :userFilter", { userFilter });
    }

    if (query.cardId) {
        queryBuilder.andWhere("user.cardId = :cardIdFilter", { cardIdFilter: Number(query.cardId) });
    }

    const typeFilter = query.typeId || (query.type && typeof query.type === 'object' ? query.type.id : query.type);
    if (typeFilter) {
        queryBuilder.andWhere("record.type.id = :typeFilter", { typeFilter: Number(typeFilter) });
    }

    const userTypeFilter = query.userTypeId || query.userType;
    if (userTypeFilter) {
        queryBuilder.andWhere("userType.id = :userTypeFilter", { userTypeFilter: Number(userTypeFilter) });
    }

    if (query.currency) {
        queryBuilder.andWhere("user.currency = :currency", { currency: query.currency });
    }

    let dateFrom: any = (query.date && typeof query.date === 'object' ? query.date.from : undefined) || query.from;
    let dateTo: any = (query.date && typeof query.date === 'object' ? query.date.to : undefined) || query.to;

    if (dateFrom && dateTo) {
        const fromDate = new Date(new Date(dateFrom).setHours(0, 0, 0, 0));
        const toDate = new Date(new Date(dateTo).setHours(23, 59, 59, 999));
        queryBuilder.andWhere("record.date BETWEEN :fromDate AND :toDate", { fromDate, toDate });
    } else if (dateFrom) {
        const fromDate = new Date(new Date(dateFrom).setHours(0, 0, 0, 0));
        queryBuilder.andWhere("record.date >= :fromDate", { fromDate });
    } else if (dateTo) {
        const toDate = new Date(new Date(dateTo).setHours(23, 59, 59, 999));
        queryBuilder.andWhere("record.date <= :toDate", { toDate });
    }

    queryBuilder
        .orderBy({ "record.date": "ASC", "record.createdAt": "ASC" });

    if (!noPagination) {
        queryBuilder
            .skip(skip)
            .take(limit);
    }

    const [records, count] = await queryBuilder.getManyAndCount();

    const formattedRecords = records.map(({ checksFrom, checksTo, images, ...record }) => ({
        ...record,
        checks: [...(checksFrom || []), ...(checksTo || [])].map((check: any) => ({
            ...check,
            images: check.images?.map((image: any) => image.name || image) || []
        })),
        images: images?.map((image: any) => image.name || image) || []
    }));

    return {
        data: formattedRecords,
        total: count,
        page: noPagination ? 1 : Number(page),
        totalPages: noPagination ? 1 : Math.ceil(count / limit)
    };
};

export default { createRecord, updateRecord, deleteRecord, getRecords };

