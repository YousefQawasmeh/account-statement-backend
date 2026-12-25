import express from 'express';
import { User } from '../db/entity/User.js';
import { createUser, getNewCardId, getAllUsers, getUser, updateUser, getUsersWithMismatchedTotal } from '../controlers/index.js'
import { authenticate, adminOnly, anyRole, editorOrAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get('/', authenticate, anyRole, async (req, res) => {
  const users = await getAllUsers((req as any).tenantId);
  res.send(users);
});

router.get('/newCardId/:cardType', authenticate, anyRole, async (req, res) => {
  try {
    const newCardId = await getNewCardId(+req.params.cardType, (req as any).tenantId);
    res.send({ cardId: newCardId });
  }
  catch (error) {
    console.error(error);
    res.status(500).send("Something went wrong, " + error);
  }
});

router.get('/usersWithMismatchedTotal', authenticate, anyRole, async (req, res) => {
  const usersWithMismatchedTotal = await getUsersWithMismatchedTotal((req as any).tenantId);
  res.send(usersWithMismatchedTotal);
});

router.get('/:id', authenticate, anyRole, async (req, res) => {
  try {
    const id = req.params.id;
    const user = await getUser({ id }, (req as any).tenantId);
    res.send(user);
  } catch (error) {
    res.status(404).send("User not found!")
  }
});

router.get('/card/:cardId', authenticate, anyRole,  async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const user = await getUser({ cardId }, (req as any).tenantId);
    res.send(user);
  } catch (error) {
    res.status(404).send("User not found!")
  }
});

router.post('/', authenticate, editorOrAdmin, async (req, res) => {
  try {
    if (!req.body.type) return res.status(400).send("Type is required");
    if (!req.body.name) return res.status(400).send("Name is required");
    if (!req.body.currency) return res.status(400).send("Currency is required");

    const newUser = await createUser(req.body, (req as any).tenantId);
    res.status(201).send(newUser);
  }
  catch (error) {
    console.error(error);
    res.status(500).send("Something went wrong, " + error);
  }
});

router.put('/:id', authenticate, editorOrAdmin, async (req, res) => {
  const id = req.params.id;
  try {
    const keysCanNotBeUpdated = ["id", "cardId", "type", "total", "balance"];
    const updatedUser = await updateUser({ id }, Object.keys(req.body)?.reduce((acc: any, key: string) => {
      if (keysCanNotBeUpdated.includes(key)) return acc
      return ({ ...acc, [key]: req.body[key] })
    }, {}), (req as any).tenantId);
    if (updatedUser) {
      res.status(200).send(updatedUser);
    }
    else {
      res.status(404).send("User not found!");
    }
  }
  catch (error) {
    console.error(error);
    res.status(500).send("Something went wrong, " + error);
  }

});

router.put('/:cardId', authenticate, editorOrAdmin, async (req, res) => {
  const cardId = Number(req.params.cardId);
  try {
    const updatedUser = await updateUser({ cardId }, req.body, (req as any).tenantId);
    if (updatedUser) {
      res.status(200).send(updatedUser);
    }
    else {
      res.status(404).send("User not found!");
    }
  }
  catch (error) {
    console.error(error);
    res.status(500).send("Something went wrong, " + error);
  }
});


// TODO: delete user will not delete it from the database it will just mark it as deleted
router.delete('/:id', authenticate, adminOnly, async (req, res) => {
  try {
    const id = req.params.id;
    const user = await User.findOneBy({ id, tenantId: (req as any).tenantId });
    if (user) {
      await user.remove();
      res.send('User Deleted');
    } else {
      res.status(404).send('User not found!');
    }
  } catch (error) {
    res.status(500)
      .send(`Something went wrong!`);
  }
});
// TODO: delete user will not delete it from the database it will just mark it as deleted
router.delete('/:cardId', authenticate, adminOnly, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const user = await User.findOneBy({ cardId, tenantId: (req as any).tenantId });
    if (user) {
      await user.remove();
      res.send('User Deleted');
    } else {
      res.status(404).send('User not found!');
    }
  } catch (error) {
    res.status(500)
      .send(`Something went wrong!`);
  }
});

export default router;