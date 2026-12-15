import type { ReactElement } from 'react';
import { LoaderPanel } from './loader';

export function LoadingBlock(props: { testid: string; text?: string; size?: 48 | 96 }): ReactElement {
  return <LoaderPanel testid={props.testid} text={props.text ?? 'Loading…'} size={props.size ?? 96} />;
}
