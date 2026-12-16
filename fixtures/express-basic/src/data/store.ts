import { HttpError } from '../middleware/errors.js';

export interface Book {
  id: string;
  title: string;
  author: string;
}

const books = new Map<string, Book>();

export function findBooks(match: (book: Book) => boolean): Book[] {
  return [...books.values()].filter(match);
}

export function loadBook(id: string): Book {
  const book = books.get(id);
  if (!book) throw new HttpError(404, `no book ${id}`);
  return book;
}

export function insertBook(input: Omit<Book, 'id'>): Book {
  const book = { ...input, id: String(books.size + 1) };
  books.set(book.id, book);
  return book;
}

export function deleteBook(id: string): void {
  books.delete(id);
}
