import { Router } from 'express';
import { toolController } from '../container';

export const toolRouter = Router();

toolRouter.get('/', (req, res) => toolController.list(req, res));
toolRouter.get('/:id', toolController.show);
