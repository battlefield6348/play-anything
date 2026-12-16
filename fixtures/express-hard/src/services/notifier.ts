export interface Notifier {
  notify(message: string): void;
}

export class EmailNotifier implements Notifier {
  notify(message: string): void {
    console.log(`email: ${message}`);
  }
}
