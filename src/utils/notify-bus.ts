import type { PublicNotification } from "./notifications";

type NotificationListener = (item: PublicNotification) => void;

const listeners = new Set<NotificationListener>();

export function onNotification(listener: NotificationListener): void {
  listeners.add(listener);
}

export function emitNotification(item: PublicNotification): void {
  for (const listener of listeners) {
    listener(item);
  }
}
