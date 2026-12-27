import type { Semaphore } from "../domain/semaphore";

export function TrafficLight({ semaphore, large = false }: { semaphore: Semaphore; large?: boolean }) {
  return (
    <div className={`light ${semaphore.level}`} title={semaphore.reason}>
      <span className={`lamp ${semaphore.level}`} style={large ? { width: 42, height: 42 } : undefined} />
      <small>{semaphore.shortLabel}</small>
    </div>
  );
}
