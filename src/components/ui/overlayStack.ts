export interface OverlayStackEntryInput {
  id: string;
  close: () => void;
  isBlocking: () => boolean;
  getContainer: () => HTMLElement | null;
}

export interface OverlayStackEntry extends OverlayStackEntryInput {
  order: number;
}

export interface OverlayStackRegistration {
  order: number;
  unregister: () => void;
}

/**
 * Tracks active overlays in opening order. The newest active entry is topmost.
 */
export class OverlayStack {
  private entries = new Map<string, OverlayStackEntry>();
  private nextOrder = 0;
  private listeners = new Set<() => void>();

  register(entry: OverlayStackEntryInput): OverlayStackRegistration {
    this.entries.delete(entry.id);
    const registered: OverlayStackEntry = {
      ...entry,
      order: ++this.nextOrder,
    };
    this.entries.set(entry.id, registered);
    this.emit();

    let active = true;
    return {
      order: registered.order,
      unregister: () => {
        if (!active) return;
        active = false;
        if (this.entries.get(entry.id) === registered) {
          this.entries.delete(entry.id);
          this.emit();
        }
      },
    };
  }

  getEntries(): OverlayStackEntry[] {
    return Array.from(this.entries.values());
  }

  getTopmost(): OverlayStackEntry | null {
    const entries = this.getEntries();
    return entries.length > 0 ? entries[entries.length - 1] : null;
  }

  getTopmostBlocking(): OverlayStackEntry | null {
    const entries = this.getEntries();
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      if (entries[index].isBlocking()) return entries[index];
    }
    return null;
  }

  isTopmost(id: string): boolean {
    return this.getTopmost()?.id === id;
  }

  hasBlocking(): boolean {
    return this.getEntries().some((entry) => entry.isBlocking());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getBlockingSnapshot = (): boolean => this.hasBlocking();

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}
