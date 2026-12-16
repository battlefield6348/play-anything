import type { ToolService } from '@services';
import type { Request, Response } from 'express';

export class ToolController {
  constructor(private readonly service: ToolService) {}

  list(_req: Request, res: Response): void {
    res.json(this.service.listTools());
  }

  show = (req: Request<{ id: string }>, res: Response): void => {
    res.json(this.service.getTool(req.params.id));
  };
}
