// What the engine has to tell people. The engine runs in a worker that knows no language, so it hands out
// the English sentence and its values, and the page turns them into words.
import { rtl, t } from "@/i18n";

export type Values = Record<string, string | number>;
export type Say = { text: string; values?: Values };

/** The name of a file inside a sentence. A long one keeps its beginning and its end, and one in Latin letters its order in Arabic. */
export function told(name: string): string {
  const signs = [...name];
  const short = signs.length > 44 ? `${signs.slice(0, 26).join("").trimEnd()}…${signs.slice(-14).join("").trimStart()}` : name;
  return rtl() ? `\u2068${short}\u2069` : short;
}

export const said = ({ text, values }: Say): string => t(text, typeof values?.name === "string" ? { ...values, name: told(values.name) } : values);

/** A problem that is explained to the person in front of the page. */
export class Trouble extends Error {
  readonly say: Say;
  constructor(text: string, values?: Values) {
    super(text);
    this.name = "Trouble";
    this.say = { text, values };
  }
}

const memory = /allocation|memory|array buffer|array length|invalid typed array/i;

/** What to show for any error, also for one that nobody expected. */
export function troubleOf(error: unknown): Say {
  if (error instanceof Trouble) return error.say;
  const { name, message } = (error ?? {}) as { name?: string; message?: string };
  if (name === "Trouble") return (error as Trouble).say;
  if (name === "RangeError" && memory.test(message ?? "")) return { text: "Your browser ran out of memory while processing this file. Try a smaller file or fewer pages." };
  return { text: "Something in this file could not be processed. Nothing was changed." };
}
