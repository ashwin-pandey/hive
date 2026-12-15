import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { HiveLoader } from './hive-loader';

const SHOW_AFTER_MS = 300;
const MIN_VISIBLE_MS = 600;

/** True once `active` has lasted 300 ms, and stays true until the loader has been visible for at least 600 ms (no flicker). */
export function useLoaderGate(active: boolean): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (active) {
      const t = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
      return () => clearTimeout(t);
    }
    if (!visible) return undefined;
    const t = setTimeout(() => setVisible(false), MIN_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [active, visible]);
  return visible;
}

/** The Hive loader with the console's timing rules: nothing for the first 300 ms, then at least 600 ms on screen. */
export function Loader(props: { active: boolean; size?: number; label?: string; testid?: string }): ReactElement | null {
  const visible = useLoaderGate(props.active);
  if (!visible) return null;
  return (
    <span data-testid={props.testid ?? 'hive-loader'} style={{ display: 'inline-flex', verticalAlign: 'middle', marginRight: 6 }}>
      <HiveLoader size={props.size ?? 20} label={props.label ?? 'Loading'} />
    </span>
  );
}

/** A centered loader with a visible line of text, for a page or a panel. */
export function LoaderPanel(props: { size?: 48 | 96; text: string; testid: string }): ReactElement {
  return (
    <div className="card muted" role="status" data-testid={props.testid} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 16px' }}>
      <Loader active size={props.size ?? 96} label={props.text} testid={props.testid + '-mark'} />
      <span>{props.text}</span>
    </div>
  );
}
