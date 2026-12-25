import { DataSource } from 'typeorm';
import { User } from './entity/User.js';
import { Record } from './entity/Record.js';
import { RecordType } from './entity/RecordType.js';
import { UserType } from './entity/UserType.js';
import { Check } from './entity/Check.js';
import { Bank } from './entity/Bank.js';
import { Image } from './entity/Image.js';
import { Reminder } from './entity/Reminder.js';
import { Employee } from './entity/Employee.js';
import { Tenant } from './entity/Tenant.js';

const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    entities: [User, Record, RecordType, UserType, Check, Bank, Image, Reminder, Employee, Tenant],
    synchronize: process.env.NODE_ENV !== 'production',
    logging: true,
    // logging: process.env.NODE_ENV === 'development',
    database: 'account-statement',
    migrations: [__dirname + '/migration/*.js'],
});

export default dataSource;