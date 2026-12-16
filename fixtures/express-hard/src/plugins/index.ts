export function loadPlugin(name: string): void {
  const plugin = require(`./${name}`);
  plugin.install();
}
