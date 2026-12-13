const SYSTEM_MARKER = '<!-- SYSTEM -->';
const USER_MARKER = '<!-- USER -->';
const SYSTEM_LINE = `\n${SYSTEM_MARKER}\n`;
const USER_LINE = `\n${USER_MARKER}\n`;

export function splitTemplate(text: string): { system: string; user: string } {
  const systemCount = text.split(SYSTEM_LINE).length - 1;
  const userCount = text.split(USER_LINE).length - 1;
  if (systemCount !== 1 || userCount !== 1) {
    throw new Error('template needs exactly one SYSTEM marker line and one USER marker line');
  }

  const s = text.indexOf(SYSTEM_LINE);
  const u = text.indexOf(USER_LINE);
  if (u < s) {
    throw new Error('SYSTEM marker must come before USER marker');
  }

  const system = text.slice(s + SYSTEM_MARKER.length + 2, u);
  const user = text.slice(u + USER_MARKER.length + 2);

  return {
    system: system.replace(/^\n+/, '').replace(/\n+$/, ''),
    user: user.replace(/^\n+/, '').replace(/\n+$/, ''),
  };
}
