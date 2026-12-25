import {
    Entity,
    Column,
    PrimaryGeneratedColumn,
    BaseEntity,
    CreateDateColumn,
    ManyToOne,
    UpdateDateColumn,
    DeleteDateColumn,
    JoinColumn,
    OneToMany
} from "typeorm";
import { User } from "./User.js";
import { RecordType } from "./RecordType.js";
import { Check } from "./Check.js";
import { Image } from "./Image.js";

@Entity()
export class Record extends BaseEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @ManyToOne(() => User, user => user.records)
    @JoinColumn({ name: 'userId' })
    user!: User;

    @ManyToOne(() => RecordType, type => type.records)
    @JoinColumn({ name: 'typeId' })
    type!: RecordType;

    @Column({ default: () => "CURRENT_TIMESTAMP()" })
    date!: Date;

    @CreateDateColumn({ default: () => 'CURRENT_TIMESTAMP()' })
    createdAt!: Date;

    @UpdateDateColumn({ nullable: true, default: null })
    updatedAt!: Date;

    @DeleteDateColumn({ nullable: true, default: null })
    deletedAt!: Date;

    @Column("decimal", {
        precision: 12,
        scale: 2,
        default: 0,
        transformer: {
            to: (val: number) => val,
            from: (val: string) => parseFloat(val || "0")
        }
    })
    amount!: number;

    @Column({ nullable: true, length: 256 })
    notes!: string;

    @OneToMany(() => Check, (check: Check) => check.fromRecord, { eager: true })
    checksFrom!: Check[];

    @OneToMany(() => Check, check => check.toRecord, { eager: true })
    checksTo!: Check[];

    @OneToMany(() => Image, image => image.record, { eager: true })
    images!: Image[];

    @Column({ type: "int", default: 1 })
    tenantId!: number;
}
