import type { Request, Response } from 'express';
import { describeStep } from '../domain/steps';
import { queue } from '../services/queue';

const actions = {
  pause(id: string) {
    return queue.setState(id, 'paused');
  },
  resume(id: string) {
    return queue.setState(id, 'queued');
  },
};

export const jobs = {
  act(req: Request, res: Response): void {
    const action = req.params.action as keyof typeof actions;
    res.json(actions[action](req.params.id));
  },

  async status(_req: Request, res: Response): Promise<void> {
    const counts: Record<string, number> = {};
    queue.eachState((state) => {
      counts[state] = (counts[state] ?? 0) + 1;
    });
    res.json(counts);
  },

  outline(req: Request, res: Response): void {
    res.json(describeStep(queue.find(req.params.id).root));
  },
};
