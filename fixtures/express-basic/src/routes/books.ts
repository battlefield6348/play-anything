import express from 'express';
import { createBook, getBook, listBooks, removeBook } from '../handlers/books.js';
import { requireApiKey } from '../middleware/auth.js';
import { validateBook } from '../middleware/validate.js';

export const booksRouter = express.Router();

booksRouter.get('/', listBooks);
booksRouter.post('/', requireApiKey, validateBook, createBook);
booksRouter.route('/:id').get(getBook).delete(requireApiKey, removeBook);
