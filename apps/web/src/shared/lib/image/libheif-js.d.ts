declare module "libheif-js/libheif-wasm/libheif.js" {
  interface HeifImage {
    is_primary(): boolean;
    get_width(): number;
    get_height(): number;
    display(target: ImageData, done: (pixels: ImageData | null) => void): void;
    free(): void;
  }

  export default function load(options: { readonly locateFile: () => string }): Promise<{
    readonly HeifDecoder: new () => { decode(bytes: Uint8Array): ReadonlyArray<HeifImage> };
  }>;
}
