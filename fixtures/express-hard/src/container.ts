import { EmailNotifier } from './services/notifier';
import { queue } from './services/queue';
import { JobRunner } from './services/runner';

class Container {
  private readonly factories = new Map<string, () => unknown>();

  register(name: string, factory: () => unknown): void {
    this.factories.set(name, factory);
  }

  resolve(name: string): any {
    const factory = this.factories.get(name);
    if (!factory) throw new Error(`nothing registered as ${name}`);
    return factory();
  }
}

export const container = new Container();

container.register('notifier', () => new EmailNotifier());
container.register('runner', () => new JobRunner(queue, container.resolve('notifier')));
