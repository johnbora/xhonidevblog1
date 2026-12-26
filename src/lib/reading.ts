/** Minutes to read a Markdown text: 230 words a minute, never under one. */
export function readingMinutes(markdown = ''): number {
  const words = markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu);
  return Math.max(1, Math.round((words?.length ?? 0) / 230));
}

/** True when a text opens with its own picture, so it needs no other cover. */
export function opensWithPicture(markdown = ''): boolean {
  return /^!\[/.test(markdown.replace(/<!--[\s\S]*?-->/g, '').trimStart());
}
