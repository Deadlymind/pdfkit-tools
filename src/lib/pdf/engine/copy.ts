// Puts pages into a new document, with everything that belongs to them and nothing else.
//
// pdf-lib can copy pages too, but it follows every reference it meets. A link to a page that was left out
// then brings that page along, text and all, where nobody sees it. And what the document itself knows about
// its pages stays behind: bookmarks, the list of form fields, named targets of links, layers that are switched
// off. This copier is told beforehand which objects are out of bounds, and carries the rest over.
import { type PDFContext, PDFArray, PDFBool, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNull, PDFNumber, type PDFObject, PDFPage, PDFPageLeaf, PDFPageTree, PDFRawStream, PDFRef, PDFStream, PDFString } from "pdf-lib";
import { frameOf } from "./page-frame";
import { drawingsIn, isShared, neededFrom } from "./lists";
import { dictAt, drawingOf, itemsOf, key, listAt, nameAt, numberAt, refAt, textAt, textOf } from "./low";

/** Things of the original that a new document cannot have, for people to know. */
export type Note = "signature" | "tags" | "attachments" | "script-form";

export class Copier {
  private readonly made = new Map<PDFRef, PDFRef>();
  private readonly waiting: [PDFObject, PDFRef][] = [];
  constructor(
    private readonly from: PDFContext,
    private readonly to: PDFContext,
    /** Where a reference goes instead: to a page in its new place, or nowhere. */
    private readonly known: ReadonlyMap<PDFRef, PDFRef | null>,
    /** Which lists of resources are cut down to what their owners name. */
    private readonly trim: "none" | "shared" | "all" = "none",
  ) {}

  ref(ref: PDFRef): PDFRef | typeof PDFNull {
    const known = this.known.get(ref);
    if (known !== undefined) return known ?? PDFNull;
    let made = this.made.get(ref);
    if (!made) {
      const value = this.from.lookup(ref);
      if (!value) return PDFNull;
      made = this.to.nextRef();
      this.made.set(ref, made);
      this.waiting.push([value, made]);
    }
    return made;
  }

  /** A copy that may still point at objects that wait: call `finish` before anybody reads it. */
  copy(one: PDFObject): PDFObject {
    if (one instanceof PDFRef) return this.ref(one);
    if (one instanceof PDFDict) return this.dict(one);
    if (one instanceof PDFArray) {
      const list = PDFArray.withContext(this.to);
      for (let index = 0; index < one.size(); index += 1) list.push(this.copy(one.get(index)));
      return list;
    }
    if (one instanceof PDFRawStream) return PDFRawStream.of(this.dict(one.dict, one), one.contents);
    if (one instanceof PDFStream) {
      const stream = one.clone(this.to);
      for (const [name, value] of one.dict.entries()) stream.dict.set(name, this.copy(value));
      return stream;
    }
    return one.clone(this.to);
  }
  private dict(one: PDFDict, owner: PDFObject = one): PDFDict {
    const dict = PDFDict.withContext(this.to);
    for (const [name, value] of one.entries()) dict.set(name, name === key("Resources") ? this.list(value, () => drawingsIn(owner)) : this.copy(value));
    return dict;
  }

  /** A list of resources. When it also belongs to others, only what these drawings name comes along. */
  list(value: PDFObject, drawings: () => Uint8Array[] | undefined, inherited = false): PDFObject {
    const list = this.trim === "none" ? undefined : this.from.lookup(value);
    if (!(list instanceof PDFDict) || !(this.trim === "all" || inherited || isShared(this.from, value))) return this.copy(value);
    const read = drawings();
    const needed = read && neededFrom(list, read);
    if (!needed || needed.all) return this.copy(value);
    const own = PDFDict.withContext(this.to);
    for (const [kind, all] of list.entries()) own.set(kind, this.copy(needed.kinds.get(kind) ?? all));
    return own;
  }

  /** Long chains of objects are copied one after the other, so that they cannot overflow the stack. */
  finish(): void {
    for (let next = this.waiting.pop(); next; next = this.waiting.pop()) this.to.assign(next[1], this.copy(next[0]));
  }
}

/** For things that stand on a page. Pages, the page tree and the catalog do not come along with them. */
export function copierFor(from: PDFDocument, to: PDFDocument): Copier {
  const known = new Map<PDFRef, null>();
  for (const { ref } of from.getPages()) known.set(ref, null);
  for (const ref of branchesOf(from)) known.set(ref, null);
  for (const one of [from.context.trailerInfo.Root, from.context.trailerInfo.Info]) if (one instanceof PDFRef) known.set(one, null);
  return new Copier(from.context, to.context, known);
}

const most = 20_000;

/** Every node of the page tree that is no page. */
function branchesOf(doc: PDFDocument): PDFRef[] {
  const found: PDFRef[] = [];
  const queue = [refAt(doc.catalog, "Pages")];
  while (queue.length && found.length < most) {
    const ref = queue.pop();
    if (!ref || found.includes(ref)) continue;
    const node = doc.context.lookup(ref);
    if (!(node instanceof PDFPageTree)) continue;
    found.push(ref);
    const kids = node.Kids();
    for (let index = 0; index < kids.size(); index += 1) {
      const kid = kids.get(index);
      if (kid instanceof PDFRef && doc.context.lookup(kid) instanceof PDFPageTree) queue.push(kid);
    }
  }
  return found;
}

/** Targets of links that have a name instead of a page. */
export function namedTargets(doc: PDFDocument): Map<string, PDFArray> {
  const found = new Map<string, PDFArray>();
  const take = (name: string | undefined, value: PDFObject | undefined) => {
    const target = value instanceof PDFDict ? value.lookup(key("D")) : value;
    if (name !== undefined && target instanceof PDFArray) found.set(name, target);
  };
  for (const [name, value] of dictAt(doc.catalog, "Dests")?.entries() ?? []) take(name.decodeText(), doc.context.lookup(value));
  for (const [name, value] of treeOf(dictAt(dictAt(doc.catalog, "Names"), "Dests"))) take(name, value);
  return found;
}

/** A name tree as a list. */
export function treeOf(root: PDFDict | undefined): [string, PDFObject | undefined][] {
  const found: [string, PDFObject | undefined][] = [];
  const seen = new Set<PDFDict>();
  const queue = root ? [root] : [];
  while (queue.length && found.length < most) {
    const node = queue.pop();
    if (!node || seen.has(node)) continue;
    seen.add(node);
    const names = itemsOf(listAt(node, "Names"));
    for (let index = 0; index + 1 < names.length; index += 2) {
      const name = textOf(names[index]);
      if (name !== undefined) found.push([name, names[index + 1]]);
    }
    for (const kid of itemsOf(listAt(node, "Kids"))) if (kid instanceof PDFDict) queue.push(kid);
  }
  return found;
}

type Marker = { title: PDFObject; target?: PDFArray; action?: PDFObject; open: boolean; look: [PDFName, PDFObject][]; kids: Marker[] };

export type Part = {
  doc: PDFDocument;
  /** Which pages, counted from 0, in their new order. */
  pages: readonly number[];
  /** Name of the bookmark that leads to this part. */
  title?: string;
};
export type Options = {
  /** Title, author and so on come from the first part. */
  info?: boolean;
  /** Attached files come along. Only right when no page is left out. */
  attachments?: boolean;
  /** Each part begins on a right-hand page, for printing on both sides. */
  odd?: boolean;
  /** Something was cut out of the pages: nothing may name more than it draws. */
  strict?: boolean;
};

const maker = "PDFKit";

export async function newDocument(): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  doc.setProducer(maker);
  doc.setCreator(maker);
  return doc;
}

/** The fields and everything above them that has a place on one of the pages, and those that have none. */
function fieldsOf(doc: PDFDocument, shown: ReadonlySet<PDFRef>): { roots: PDFRef[]; hidden: PDFRef[] } {
  const { context } = doc;
  const form = dictAt(doc.catalog, "AcroForm");
  const tops: PDFRef[] = [];
  const list = listAt(form, "Fields");
  for (let index = 0; index < (list?.size() ?? 0); index += 1) {
    const ref = list?.get(index);
    if (ref instanceof PDFRef) tops.push(ref);
  }
  // Fields that the form forgot to list: climb up from what is on the pages.
  for (const ref of shown) {
    let top = ref;
    let dict = context.lookup(ref);
    for (let steps = 0; steps < 50 && dict instanceof PDFDict; steps += 1) {
      const parent = refAt(dict, "Parent");
      if (!parent) break;
      top = parent;
      dict = context.lookup(parent);
    }
    if (!tops.includes(top)) tops.push(top);
  }
  const hidden: PDFRef[] = [];
  const seen = new Set<PDFRef>();
  const alive = (ref: PDFRef, depth: number): boolean => {
    if (seen.has(ref)) return false;
    seen.add(ref);
    const dict = context.lookup(ref);
    const kids = dict instanceof PDFDict ? listAt(dict, "Kids") : undefined;
    let lives = shown.has(ref);
    if (kids && depth < 50) {
      for (let index = 0; index < kids.size(); index += 1) {
        const kid = kids.get(index);
        if (kid instanceof PDFRef && alive(kid, depth + 1)) lives = true;
      }
    }
    if (!lives) hidden.push(ref);
    return lives;
  };
  return { roots: tops.filter((ref) => alive(ref, 0)), hidden };
}

/** Whether a field, or one above it, holds a signature. */
const isSigned = (dict: PDFDict | undefined): boolean => nameAt(dict, "FT") === "Sig" && dictAt(dict, "V") !== undefined;

export function notesOf(doc: PDFDocument): Note[] {
  const notes: Note[] = [];
  const form = dictAt(doc.catalog, "AcroForm");
  const signed = (dict: PDFDict | undefined, depth = 0): boolean => isSigned(dict) || (depth < 20 && itemsOf(listAt(dict, "Kids")).some((kid) => kid instanceof PDFDict && signed(kid, depth + 1)));
  if (itemsOf(listAt(form, "Fields")).some((one) => one instanceof PDFDict && signed(one))) notes.push("signature");
  if (form?.has(key("XFA"))) notes.push("script-form");
  if (doc.catalog.has(key("StructTreeRoot"))) notes.push("tags");
  if (treeOf(dictAt(dictAt(doc.catalog, "Names"), "EmbeddedFiles")).length) notes.push("attachments");
  return notes;
}

type Form = { dict: PDFDict; fields: PDFArray; names: Set<string> };

/** Builds one document from pages of one or several others. */
export class Binder {
  private readonly outline: Marker[] = [];
  private form: Form | undefined;
  private layers: PDFDict | undefined;
  private readonly attached: [string, PDFObject][] = [];
  private readonly notes = new Set<Note>();
  private constructor(
    readonly out: PDFDocument,
    private readonly options: Options,
  ) {}

  static async start(options: Options = {}): Promise<Binder> {
    return new Binder(await newDocument(), options);
  }

  add({ doc, pages, title }: Part): void {
    const { out, options } = this;
    const { context } = out;
    const source = doc.getPages();
    if (options.odd && out.getPageCount() % 2) {
      const last = frameOf(out.getPage(out.getPageCount() - 1));
      out.addPage([last.width, last.height]);
    }

    // What the copier may not follow: pages that stay out, the page tree, the catalog, fields without a place.
    const known = new Map<PDFRef, PDFRef | null>();
    for (const { ref } of source) known.set(ref, null);
    for (const ref of branchesOf(doc)) known.set(ref, null);
    for (const one of [doc.context.trailerInfo.Root, doc.context.trailerInfo.Info]) if (one instanceof PDFRef) known.set(one, null);
    const news = pages.map(() => context.nextRef());
    pages.forEach((from, index) => {
      if (!known.get(source[from].ref)) known.set(source[from].ref, news[index]);
    });
    const kept = new Set(pages);
    const marks = new Set<PDFRef>();
    const shown = new Set<PDFRef>();
    source.forEach(({ node }, index) => {
      const annots = listAt(node, "Annots");
      for (let at = 0; at < (annots?.size() ?? 0); at += 1) {
        const ref = annots?.get(at);
        if (!(ref instanceof PDFRef)) continue;
        if (!kept.has(index)) {
          // A mark may be listed on two pages by mistake: then it belongs to the one that is kept.
          if (!marks.has(ref)) known.set(ref, null);
          continue;
        }
        marks.add(ref);
        known.delete(ref);
        const annot = doc.context.lookup(ref);
        if (annot instanceof PDFDict && nameAt(annot, "Subtype") === "Widget") shown.add(ref);
      }
    });
    const { roots, hidden } = fieldsOf(doc, shown);
    for (const ref of hidden) known.set(ref, null);

    const copier = new Copier(doc.context, context, known, options.strict ? "all" : kept.size < source.length ? "shared" : "none");
    const targets = namedTargets(doc);
    const newRefs = new Map(source.map(({ ref }) => [ref, known.get(ref) ?? undefined]));
    /** A target in the new document, or nothing when its page is not there. */
    const targetOf = (one: PDFObject | undefined): PDFArray | undefined => {
      const named = one instanceof PDFName ? one.decodeText() : textOf(one);
      const list = named !== undefined ? targets.get(named) : one instanceof PDFArray ? one : undefined;
      if (!list?.size()) return undefined;
      const first = list.get(0);
      const page = first instanceof PDFRef ? newRefs.get(first) : first instanceof PDFNumber ? newRefs.get(source[first.asNumber()]?.ref) : undefined;
      if (!page) return undefined;
      const target = PDFArray.withContext(context);
      target.push(page);
      for (let index = 1; index < list.size(); index += 1) target.push(copier.copy(list.get(index)));
      return target;
    };
    /** The target of a link or bookmark in this document. Null when it leads somewhere else. */
    const aim = (dict: PDFDict): PDFObject | undefined | null => {
      const straight = dict.lookup(key("Dest"));
      if (straight) return straight;
      const action = dictAt(dict, "A");
      return nameAt(action, "S") === "GoTo" ? action?.lookup(key("D")) : null;
    };

    pages.forEach((from, index) => {
      const { node } = source[from];
      const map = new Map<PDFName, PDFObject>();
      for (const name of PDFPageLeaf.InheritableEntries) {
        const value = node.getInheritableAttribute(key(name));
        if (value && name !== "Resources") map.set(key(name), copier.copy(value));
      }
      const resources = node.getInheritableAttribute(key("Resources"));
      const own = () => {
        const drawing = drawingOf(node.Contents());
        return drawing && [drawing];
      };
      if (resources) map.set(key("Resources"), copier.list(resources, own, !node.has(key("Resources"))));
      for (const [name, value] of node.entries()) {
        // Its place in the old tree, in articles and in the tags, and a small picture that may be out of date.
        if (["Parent", "B", "StructParents", "Thumb", "PieceInfo", "Annots", "Type", "Resources"].includes(name.decodeText())) continue;
        map.set(name, copier.copy(value));
      }
      map.set(key("Type"), key("Page"));
      const annots = listAt(node, "Annots");
      if (annots?.size()) {
        const list = PDFArray.withContext(context);
        for (let at = 0; at < annots.size(); at += 1) {
          const one = annots.get(at);
          const annot = annots.lookup(at);
          if (!(annot instanceof PDFDict)) continue;
          const aimed = nameAt(annot, "Subtype") === "Link" ? aim(annot) : null;
          const target = aimed === null ? undefined : targetOf(aimed);
          // A link to a page that is not here leads nowhere.
          if (aimed !== null && !target) continue;
          if (target) {
            const link = PDFDict.withContext(context);
            for (const [name, value] of annot.entries()) if (!["A", "Dest", "StructParent", "PA"].includes(name.decodeText())) link.set(name, copier.copy(value));
            link.set(key("Dest"), target);
            list.push(context.register(link));
          } else list.push(copier.copy(one));
        }
        map.set(key("Annots"), list);
      }
      const leaf = PDFPageLeaf.fromMapWithContext(map, context);
      context.assign(news[index], leaf);
      out.addPage(PDFPage.of(leaf, news[index], out));
    });

    const first = news[0];
    const markers = this.markersOf(doc, aim, targetOf, copier);
    if (title !== undefined && first) {
      const target = context.obj([]);
      target.push(first);
      target.push(key("Fit"));
      this.outline.push({ title: PDFHexString.fromText(title), target, open: false, look: [], kids: markers });
    } else this.outline.push(...markers);

    this.takeForm(doc, roots, copier);
    this.takeLayers(doc, copier);
    if (options.attachments) for (const [name, file] of treeOf(dictAt(dictAt(doc.catalog, "Names"), "EmbeddedFiles"))) if (file) this.attached.push([name, copier.copy(file)]);
    for (const note of notesOf(doc)) if (note !== "attachments" || !options.attachments) this.notes.add(note);
    if (out.getPageCount() === pages.length) this.takeRest(doc, copier);
    copier.finish();
    this.tidyForm();
  }

  /** Bookmarks. One whose page is gone stays only as long as it holds others that lead somewhere. */
  private markersOf(doc: PDFDocument, aim: (dict: PDFDict) => PDFObject | undefined | null, targetOf: (one: PDFObject | undefined) => PDFArray | undefined, copier: Copier): Marker[] {
    const seen = new Set<PDFDict>();
    const read = (first: PDFDict | undefined, depth: number): Marker[] => {
      const found: Marker[] = [];
      for (let item = first; item && !seen.has(item) && seen.size < most && depth < 40; item = dictAt(item, "Next")) {
        seen.add(item);
        const kids = read(dictAt(item, "First"), depth + 1);
        const title = item.lookup(key("Title"));
        const aimed = aim(item);
        const target = aimed === null ? undefined : targetOf(aimed);
        const action = aimed === null ? item.lookup(key("A")) : undefined;
        if (!(title instanceof PDFString || title instanceof PDFHexString) || !(target || action || kids.length)) {
          found.push(...kids);
          continue;
        }
        const look = item.entries().filter(([name]) => ["C", "F"].includes(name.decodeText()));
        found.push({ title: title.clone(), target, action: action ? copier.copy(action) : undefined, open: (numberAt(item, "Count") ?? 0) > 0, look: look.map(([name, value]) => [name, copier.copy(value)]), kids });
      }
      return found;
    };
    return read(dictAt(dictAt(doc.catalog, "Outlines"), "First"), 0);
  }

  private takeForm(doc: PDFDocument, roots: PDFRef[], copier: Copier): void {
    const { context } = this.out;
    const old = dictAt(doc.catalog, "AcroForm");
    if (!roots.length) return;
    if (!this.form) {
      const dict = PDFDict.withContext(context);
      const fields = PDFArray.withContext(context);
      dict.set(key("Fields"), fields);
      this.form = { dict, fields, names: new Set() };
    }
    const { dict, fields, names } = this.form;
    for (const name of ["DA", "Q"]) {
      const value = old?.lookup(key(name));
      if (value && !dict.has(key(name))) dict.set(key(name), copier.copy(value));
    }
    if (old?.lookup(key("NeedAppearances")) === PDFBool.True) dict.set(key("NeedAppearances"), PDFBool.True);
    // The fonts that new entries are written with, by name. Of two with the same name the first one counts.
    const fonts = dictAt(old, "DR");
    if (fonts) {
      const mine = dictAt(dict, "DR") ?? PDFDict.withContext(context);
      dict.set(key("DR"), mine);
      for (const [kind, value] of fonts.entries()) {
        // Pictures are no typefaces. They would only be there because a page uses the same list.
        if (kind === key("XObject")) continue;
        const list = doc.context.lookup(value);
        if (!(list instanceof PDFDict)) {
          if (!mine.has(kind)) mine.set(kind, copier.copy(value));
          continue;
        }
        const own = dictAt(mine, kind.decodeText()) ?? PDFDict.withContext(context);
        mine.set(kind, own);
        for (const [name, font] of list.entries()) if (!own.has(name)) own.set(name, copier.copy(font));
      }
    }
    for (const root of roots) {
      const ref = copier.ref(root);
      if (!(ref instanceof PDFRef)) continue;
      fields.push(ref);
    }
    copier.finish();
    // Two fields with one name would share one value. In a file made of several, each keeps its own.
    const added = new Set(roots.map((root) => copier.ref(root)));
    const mine = new Set<string>();
    for (let index = 0; index < fields.size(); index += 1) {
      const field = fields.lookup(index);
      if (!added.has(fields.get(index) as PDFRef) || !(field instanceof PDFDict)) continue;
      const name = textAt(field, "T");
      if (name === undefined) continue;
      let free = name;
      for (let number = 2; names.has(free); number += 1) free = `${name}_${number}`;
      if (free !== name) field.set(key("T"), PDFHexString.fromText(free));
      mine.add(free);
    }
    for (const name of mine) names.add(name);
  }

  /** Takes the fields out of the lists that did not come along, and signatures that no longer hold. */
  private tidyForm(): void {
    if (!this.form) return;
    const { context } = this.out;
    const seen = new Set<PDFDict>();
    const tidy = (field: PDFObject | undefined, depth: number) => {
      if (!(field instanceof PDFDict) || seen.has(field) || depth > 50) return;
      seen.add(field);
      if (isSigned(field)) field.delete(key("V"));
      const kids = listAt(field, "Kids");
      if (!kids) return;
      const list = PDFArray.withContext(context);
      for (let index = 0; index < kids.size(); index += 1) {
        const kid = kids.lookup(index);
        if (!(kid instanceof PDFDict)) continue;
        tidy(kid, depth + 1);
        list.push(kids.get(index));
      }
      field.set(key("Kids"), list);
    };
    for (const field of itemsOf(this.form.fields)) tidy(field, 0);
  }

  /** Layers: which ones exist, and which are switched off. Without this list a hidden layer would show. */
  private takeLayers(doc: PDFDocument, copier: Copier): void {
    const old = dictAt(doc.catalog, "OCProperties");
    if (!old) return;
    const { context } = this.out;
    if (!this.layers) {
      this.layers = copier.copy(old) as PDFDict;
      return;
    }
    const { layers } = this;
    const join = (into: PDFDict | undefined, from: PDFDict | undefined, name: string) => {
      const more = listAt(from, name);
      if (!into || !more) return;
      const list = listAt(into, name) ?? PDFArray.withContext(context);
      for (let index = 0; index < more.size(); index += 1) list.push(copier.copy(more.get(index)));
      into.set(key(name), list);
    };
    join(layers, old, "OCGs");
    const [mine, theirs] = [dictAt(layers, "D"), dictAt(old, "D")];
    for (const name of ["Order", "ON", "OFF", "AS", "RBGroups", "Locked"]) join(mine, theirs, name);
    const base = (dict: PDFDict | undefined) => nameAt(dict, "BaseState") ?? "ON";
    if (!mine || base(mine) === base(theirs)) return;
    // In this file layers start the other way round: say it for each one that is not listed.
    const listed = new Set([...itemsOf(listAt(theirs, "ON")), ...itemsOf(listAt(theirs, "OFF"))]);
    const name = base(theirs) === "OFF" ? "OFF" : "ON";
    const list = listAt(mine, name) ?? PDFArray.withContext(context);
    const all = listAt(old, "OCGs");
    for (let index = 0; index < (all?.size() ?? 0); index += 1) if (all && !listed.has(all.lookup(index))) list.push(copier.copy(all.get(index)));
    mine.set(key(name), list);
  }

  /** What a reader needs to show the document as before: its language, and how it wants to be opened. */
  private takeRest(doc: PDFDocument, copier: Copier): void {
    for (const name of ["Lang", "ViewerPreferences", "PageLayout"]) {
      const value = doc.catalog.lookup(key(name));
      if (value) this.out.catalog.set(key(name), copier.copy(value));
    }
    if (!this.options.info) return;
    const info = doc.context.lookup(doc.context.trailerInfo.Info);
    if (!(info instanceof PDFDict)) return;
    const [title, author, subject, words] = ["Title", "Author", "Subject", "Keywords"].map((name) => textAt(info, name)?.trim());
    if (title) this.out.setTitle(title);
    if (author) this.out.setAuthor(author);
    if (subject) this.out.setSubject(subject);
    if (words) this.out.setKeywords([words]);
  }

  finish(): { doc: PDFDocument; notes: Note[] } {
    const { out, form, layers, attached } = this;
    const { context } = out;
    if (form?.fields.size()) out.catalog.set(key("AcroForm"), context.register(form.dict));
    if (layers) out.catalog.set(key("OCProperties"), context.register(layers));
    if (attached.length) {
      const taken = new Set<string>();
      const list = attached.map(([name, file]): [string, PDFObject] => {
        let free = name;
        for (let number = 2; taken.has(free); number += 1) free = `${name} (${number})`;
        taken.add(free);
        return [free, file];
      });
      list.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      const names = PDFArray.withContext(context);
      for (const [name, file] of list) {
        names.push(PDFHexString.fromText(name));
        names.push(file);
      }
      const files = PDFDict.withContext(context);
      files.set(key("Names"), names);
      const tree = PDFDict.withContext(context);
      tree.set(key("EmbeddedFiles"), files);
      out.catalog.set(key("Names"), context.register(tree));
    }
    if (this.outline.length) writeOutline(out, this.outline);
    return { doc: out, notes: [...this.notes] };
  }
}

function writeOutline(doc: PDFDocument, markers: Marker[]): void {
  const { context } = doc;
  const root = context.nextRef();
  /** Writes a row of bookmarks and says how many of them can be seen. */
  const write = (list: Marker[], parent: PDFRef): { first: PDFRef; last: PDFRef; count: number } => {
    const refs = list.map(() => context.nextRef());
    let count = list.length;
    list.forEach((marker, index) => {
      const dict = PDFDict.withContext(context);
      dict.set(key("Title"), marker.title);
      dict.set(key("Parent"), parent);
      if (index) dict.set(key("Prev"), refs[index - 1]);
      if (index + 1 < refs.length) dict.set(key("Next"), refs[index + 1]);
      if (marker.target) dict.set(key("Dest"), marker.target);
      else if (marker.action) dict.set(key("A"), marker.action);
      for (const [name, value] of marker.look) dict.set(name, value);
      if (marker.kids.length) {
        const inside = write(marker.kids, refs[index]);
        dict.set(key("First"), inside.first);
        dict.set(key("Last"), inside.last);
        dict.set(key("Count"), PDFNumber.of(marker.open ? inside.count : -inside.count));
        if (marker.open) count += inside.count;
      }
      context.assign(refs[index], dict);
    });
    return { first: refs[0], last: refs[refs.length - 1], count };
  };
  const { first, last, count } = write(markers, root);
  const dict = PDFDict.withContext(context);
  dict.set(key("Type"), key("Outlines"));
  dict.set(key("First"), first);
  dict.set(key("Last"), last);
  dict.set(key("Count"), PDFNumber.of(count));
  context.assign(root, dict);
  doc.catalog.set(key("Outlines"), root);
}

/** A new document from pages of others. */
export async function bind(parts: readonly Part[], options: Options = {}): Promise<{ doc: PDFDocument; notes: Note[] }> {
  const binder = await Binder.start(options);
  for (const part of parts) binder.add(part);
  return binder.finish();
}
