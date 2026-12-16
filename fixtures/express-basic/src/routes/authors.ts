import { Router } from 'express';
import { findBooks } from '../data/store.js';
import { requireApiKey } from '../middleware/auth.js';

const router = Router();

router.use(requireApiKey);

router.get('/:name/books', (req, res) => {
  const books = findBooks((book) => book.author === req.params.name);
  res.json(books);
});

export default router;
