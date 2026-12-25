import express from 'express';
import { Check } from '../db/entity/Check.js';
import { IsNull, Not } from 'typeorm';
import { authenticate, adminOnly, anyRole, editorOrAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get('/', authenticate, anyRole, async (req, res) => {
  const filters: any = {};
  if (req.query.available === 'true') {
    filters['available'] = true
  }
  const checks = await Check.find({ where: { ...filters, tenantId: (req as any).tenantId }, relations: ['fromRecord', 'bank', 'fromRecord.user', 'toRecord', 'toRecord.user'] });
  const responseChecks = checks.map(check => {
    return { ...check, images: check.images.map(image => image.name) }
  })
  res.send(responseChecks);
});

router.get('/:id', authenticate, anyRole, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const check = await Check.findOne({ where: { id, tenantId: (req as any).tenantId }, relations: ['fromRecord', 'bank', 'fromRecord.user', 'toRecord', 'toRecord.user'] });
    res.send(check);
  } catch (error) {
    res.status(404).send("Check not found!")
  }
});

router.post('/', authenticate, editorOrAdmin, async (req, res) => {
  try {
    if (req.body.amount === undefined || req.body.amount === null || req.body.amount === '') return res.status(400).send("Amount is required");
    if (isNaN(+req.body.amount)) return res.status(400).send("Amount must be a number");
    if (!req.body.currency) return res.status(400).send("Currency is required");

    const check = new Check();
    check.amount = +req.body.amount;
    check.checkNumber = req.body.checkNumber;
    // check.record = req.body.record;
    check.bank = req.body.bank;
    check.dueDate = req.body.dueDate;
    check.available = req.body.available !== false;
    check.currency = req.body.currency;
    check.tenantId = (req as any).tenantId;
    const newCheck = await check.save();
    res.status(201).send(newCheck);
  } catch (error) {
    res.status(500).send("Something went wrong: " + error);
  }
});

router.put('/:id', authenticate, editorOrAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const check = await Check.findOne({ where: { id, tenantId: (req as any).tenantId } });
    if (check) {
      if (req.body.amount !== undefined && isNaN(+req.body.amount)) return res.status(400).send("Amount must be a number");
      Object.assign(check, req.body);
      if (req.body.amount !== undefined) check.amount = +req.body.amount;
      await check.save();
      res.send(check);
    } else {
      res.status(404).send("Check not found!")
    }
  } catch (error) {
    res.status(500).send("Something went wrong: " + error);
  }
});

router.get('/deleted', authenticate, adminOnly, async (req, res) => {
  const checks = await Check.find({ withDeleted: true, relations: ['fromRecord', 'bank', 'fromRecord.user', 'toRecord', 'toRecord.user'], where: { deletedAt: Not(IsNull()), tenantId: (req as any).tenantId } });
  res.send(checks);
});

router.get('/all', authenticate, adminOnly, async (req, res) => {
  const checks = await Check.find({ withDeleted: true, relations: ['fromRecord', 'bank', 'fromRecord.user', 'toRecord', 'toRecord.user'], where: { tenantId: (req as any).tenantId } });
  res.send(checks);
});

export default router