import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { CreoClient } from '../bot';

export class EventHandler {
  constructor(private client: CreoClient) {}

  public async load() {
    const eventsPath = join(__dirname, '../events');
    const files = this.loadDir(eventsPath);

    let count = 0;
    for (const file of files) {
      const event = require(file).default;
      if (!event || !event.name || !event.execute) continue;

      if (event.emitter === 'music') {
        // Riffy emits track events globally on the Riffy instance.
        // In Shoukaku mode, per-player track events are bound directly upon player creation.
        if (this.client.isLowMemoryMode && this.client.riffy) {
          if (event.once) {
            (this.client.riffy as any).once(event.name, (...args: any[]) =>
              event.execute(...args, this.client)
            );
          } else {
            (this.client.riffy as any).on(event.name, (...args: any[]) =>
              event.execute(...args, this.client)
            );
          }
          count++;
        }
        continue;
      }

      if (event.once) {
        (this.client as any).once(event.name, (...args: any[]) =>
          event.execute(...args, this.client)
        );
      } else {
        (this.client as any).on(event.name, (...args: any[]) =>
          event.execute(...args, this.client)
        );
      }
      count++;
    }

    return `Loaded ${count} events.`;
  }

  private loadDir(dir: string, fileList: string[] = []): string[] {
    const files = readdirSync(dir);
    for (const file of files) {
      const filePath = join(dir, file);
      if (statSync(filePath).isDirectory()) {
        this.loadDir(filePath, fileList);
      } else if (filePath.endsWith('.ts') || filePath.endsWith('.js')) {
        fileList.push(filePath);
      }
    }
    return fileList;
  }
}
