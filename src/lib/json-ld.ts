/** Serialises JSON-LD for a <script> tag, escaping "<" so content can't close the tag early. */
export function jsonLdScript(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
