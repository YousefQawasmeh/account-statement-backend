import { BaseEntity, Column, Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn, AfterLoad } from "typeorm";
import { Record } from "./Record.js";
import { UserType } from "./UserType.js";
import { Reminder } from "./Reminder.js";


@Entity()
export class User extends BaseEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ nullable: false })
    cardId!: number;

    @Column({ length: 70, nullable: false })
    name!: string;

    @Column({ length: 70, nullable: true })
    subName!: string;

    @Column({ length: 20, nullable: true })
    phone!: string;

    @Column({ length: 16, nullable: true })
    phone2!: string;

    @Column({ length: 512, nullable: true })
    notes!: string;

    // @Column({ length: 50, nullable: false })
    // password!: string;

    @Column()
    active: boolean = true;
    
    @Column({ default: false })
    hidden: boolean = false;

    @Column({ default: 0 })
    limit!: number;

    @Column("decimal", {
        precision: 12,
        scale: 2,
        default: 0,
        transformer: {
            to: (val: number) => val,
            from: (val: string) => parseFloat(val || "0")
        }
    })
    balance!: number;

    get total(): number {
        return this.balance;
    }
    set total(val: number) {
        this.balance = val;
    }

    @AfterLoad()
    syncTotal() {
        this.total = this.balance;
    }

    @Column({
        type: "enum",
        enum: ["شيكل", "دينار", "دولار"],
        default: "شيكل"
    })
    currency!: string;

    @OneToMany(() => Record, (record: Record) => record.user)
    records!: Record[];

    @ManyToOne(() => UserType, type => type.users,
        {
            eager: true,
            onDelete: 'CASCADE', // SET NULL// RESTRICT
            onUpdate: 'CASCADE'
        }
    )
    type!: UserType;

    @OneToMany(() => Reminder, (reminder: Reminder) => reminder.user)
    reminders!: Reminder[]


    @Column({ type: "int", default: 1 })
    tenantId!: number;
}
