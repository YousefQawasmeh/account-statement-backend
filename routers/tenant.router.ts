import express from 'express';
import bcrypt from 'bcryptjs';
import { Tenant } from '../db/entity/Tenant.js';
import { Employee, EmployeeRole } from '../db/entity/Employee.js';
import { authenticate, adminOnly, AuthRequest } from "../middleware/auth.js";

const router = express.Router();

// Only the main tenant (id 1) admin can create/list tenants for now
const mainTenantAdmin = (req: AuthRequest, res: any, next: any) => {
    if ((req.tenantId ?? 1) !== 1) {
        res.status(403).json({ message: "Forbidden" });
        return;
    }
    next();
};

router.get('/', authenticate, adminOnly, mainTenantAdmin, async (req, res) => {
    const tenants = await Tenant.find({ order: { id: 'ASC' } });
    res.send(tenants);
});

router.post('/', authenticate, adminOnly, mainTenantAdmin, async (req, res) => {
    try {
        const { name, username, password } = req.body;
        if (!name || !username || !password) {
            res.status(400).json({ message: "name, username and password are required" });
            return;
        }
        const tenant = new Tenant();
        tenant.name = name;
        await tenant.save();

        const employee = new Employee();
        employee.username = username;
        employee.password = await bcrypt.hash(password, 10);
        employee.role = EmployeeRole.ADMIN;
        employee.tenantId = tenant.id;
        await employee.save();

        res.status(201).json({ tenant, admin: { id: employee.id, username: employee.username } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Something went wrong" });
    }
});

router.put('/:id', authenticate, adminOnly, mainTenantAdmin, async (req, res) => {
    const tenant = await Tenant.findOneBy({ id: Number(req.params.id) });
    if (!tenant) { res.status(404).json({ message: "Tenant not found" }); return; }
    if (req.body.name) tenant.name = req.body.name;
    if (typeof req.body.active === "boolean") tenant.active = req.body.active;
    await tenant.save();
    res.json(tenant);
});

export default router;
