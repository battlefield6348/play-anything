import { bus } from '../events';

export function install(): void {
  bus.on('job.state', () => console.log('audit: state changed'));
}
