import type { CSSProperties } from 'react';

export interface HiveLoaderProps {
  /** Width and height in px. Default 48. */
  size?: number;
  /** 'light' for white or paper backgrounds, 'dark' for navy backgrounds. Default 'light'. */
  theme?: 'light' | 'dark';
  /** Accessible label announced to screen readers. Default 'Loading'. */
  label?: string;
}

const BLUE = { light: '#2A66F2', dark: '#7FA8FF' } as const;
const SUN = '#FFC11F';

const CSS = `
.hive-loader__c{fill:var(--hive-blue);stroke:var(--hive-blue);stroke-width:2;stroke-linejoin:round;transform-box:fill-box;transform-origin:center;opacity:.3;animation:hive-chase 1.8s ease-in-out infinite}
.hive-loader__y{fill:#FFC11F;stroke:#FFC11F;stroke-width:2;stroke-linejoin:round;transform-box:fill-box;transform-origin:center;animation:hive-pulse 1.8s ease-in-out infinite}
.hive-loader__c1{animation-delay:0.0s}.hive-loader__c2{animation-delay:0.3s}.hive-loader__c3{animation-delay:0.6s}.hive-loader__c4{animation-delay:0.9s}.hive-loader__c5{animation-delay:1.2s}.hive-loader__c6{animation-delay:1.5s}
@keyframes hive-chase{0%{opacity:.3;transform:scale(.86)}10%{opacity:1;transform:scale(1)}35%{opacity:.3;transform:scale(.86)}100%{opacity:.3;transform:scale(.86)}}
@keyframes hive-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
@media (prefers-reduced-motion:reduce){.hive-loader__c,.hive-loader__y{animation:none}.hive-loader__c{opacity:.85;transform:none}}
`;

export function HiveLoader({ size = 48, theme = 'light', label = 'Loading' }: HiveLoaderProps) {
  const style = { '--hive-blue': BLUE[theme] } as CSSProperties;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width={size} height={size} role="status" aria-label={label} style={style}>
      <style>{CSS}</style>
      <polygon className="hive-loader__c hive-loader__c1" points="74.50,35.00 85.76,41.50 85.76,54.50 74.50,61.00 63.24,54.50 63.24,41.50" />
      <polygon className="hive-loader__c hive-loader__c2" points="61.25,57.95 72.51,64.45 72.51,77.45 61.25,83.95 49.99,77.45 49.99,64.45" />
      <polygon className="hive-loader__c hive-loader__c3" points="34.75,57.95 46.01,64.45 46.01,77.45 34.75,83.95 23.49,77.45 23.49,64.45" />
      <polygon className="hive-loader__c hive-loader__c4" points="21.50,35.00 32.76,41.50 32.76,54.50 21.50,61.00 10.24,54.50 10.24,41.50" />
      <polygon className="hive-loader__c hive-loader__c5" points="34.75,12.05 46.01,18.55 46.01,31.55 34.75,38.05 23.49,31.55 23.49,18.55" />
      <polygon className="hive-loader__c hive-loader__c6" points="61.25,12.05 72.51,18.55 72.51,31.55 61.25,38.05 49.99,31.55 49.99,18.55" />
      <polygon className="hive-loader__y" points="48.00,35.00 59.26,41.50 59.26,54.50 48.00,61.00 36.74,54.50 36.74,41.50" />
    </svg>
  );
}
