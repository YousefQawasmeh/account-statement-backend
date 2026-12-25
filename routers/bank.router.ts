import express from 'express';
import { Bank } from '../db/entity/Bank.js';
import { authenticate, adminOnly, anyRole, editorOrAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get('/', authenticate, anyRole, async (req, res) => {
  const banks = await Bank.find();
  res.send(banks);
});

router.get('/:id', authenticate, anyRole, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bank = await Bank.findOne({ where: { id } });
    res.send(bank);
  } catch (error) {
    res.status(404).send("Bank not found!")
  }
});

router.post('/', authenticate, adminOnly, async (req, res) => {
  try {
    const bank = new Bank();
    bank.id = req.body.id;
    bank.name = req.body.name;
    bank.tenantId = (req as any).tenantId;
    await bank.save();
    res.send(bank);
  } catch (error) {
    res.status(500).send("Something went wrong: " + error);
  }

});

router.put('/:id', authenticate, editorOrAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bank = await Bank.findOne({ where: { id } });
    if (bank) {
      // Object.assign(bank, req.body);
      if (req.body.name)
        bank.name = req.body.name;
      else
        res.status(400).send("Name is required!");
      await bank.save();
      res.send(bank);
    } else {
      res.status(404).send("Bank not found!")
    }
  } catch (error) {
    res.status(500).send("Something went wrong: " + error);
  }
});

// router.delete('/:id', authenticate, adminOnly, async (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const bank = await Bank.findOne({ where: { id } });
//     if (bank) {
//       await bank.remove();
//       res.send("Bank deleted!");
//     } else {
//       res.status(404).send("Bank not found!")
//     }
//   } catch (error) {
//     res.status(500).send("Something went wrong: " + error);
//   }
// });

// router.get('/deleted', authenticate, adminOnly, async (req, res) => {
//   const banks = await Bank.find({ withDeleted: true });
//   res.send(banks);
// });

// router.get('/all', authenticate, adminOnly, async (req, res) => {
//   const banks = await Bank.find({ withDeleted: true });
//   res.send(banks);
// }); 

export default router