/** The part of jsdom a test reads a page with (the package ships no types). */
declare module "jsdom" {
  export class JSDOM {
    constructor(html: string);
    readonly window: { readonly document: Document };
  }
}
