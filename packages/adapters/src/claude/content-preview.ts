import { PREVIEW_MAX } from '../constants';
import { truncate } from './truncate';

/**
 * Preview text of a `tool_result` content value.
 * A string is cut to PREVIEW_MAX. An array keeps only its text blocks, joins them with '\n',
 * and cuts the result. Anything else yields ''. Never throws.
 */
export function contentPreview(content: unknown): string {
  if (typeof content === 'string') {
    return truncate(content, PREVIEW_MAX);
  }
  if (Array.isArray(content)) {
    const texts: string[] = [];
    for (const b of content as unknown[]) {
      if (b !== null && typeof b === 'object') {
        const block = b as { type?: unknown; text?: unknown };
        if (block.type === 'text' && typeof block.text === 'string') {
          texts.push(block.text);
        }
      }
    }
    return truncate(texts.join('\n'), PREVIEW_MAX);
  }
  return '';
}
