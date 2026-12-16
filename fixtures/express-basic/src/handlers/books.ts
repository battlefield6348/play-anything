import type { Request, Response } from 'express';
import { deleteBook, findBooks, insertBook, loadBook } from '../data/store.js';

export function listBooks(_req: Request, res: Response): void {
  res.json(findBooks(() => true));
}

export function getBook(req: Request<{ id: string }>, res: Response): void {
  res.json(loadBook(req.params.id));
}

export const createBook = (req: Request, res: Response): void => {
  const book = insertBook(req.body);
  res.status(201).json(book);
};

export function removeBook(req: Request<{ id: string }>, res: Response): void {
  const book = loadBook(req.params.id);
  deleteBook(book.id);
  res.status(204).end();
}
