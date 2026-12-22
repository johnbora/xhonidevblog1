export interface Scope {
  name: string;
  text: string;
}

/** The bold-led bullets of a company record: "- **Pricing rules:** text". */
export function readScopes(body = ''): Scope[] {
  return [...body.matchAll(/^- \*\*(.+?):?\*\*:?\s*(.+)$/gm)].map(([, name, text]) => ({ name: name!, text: text!.charAt(0).toUpperCase() + text!.slice(1) }));
}
