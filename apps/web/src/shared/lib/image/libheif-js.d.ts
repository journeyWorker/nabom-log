declare module "libheif-js/libheif-wasm/libheif.js" {
  interface HeifImage {
    is_primary(): boolean;
    get_width(): number;
    get_height(): number;
    display(target: ImageData, done: (pixels: ImageData | null) => void): void;
    free(): void;
  }

  interface HeifModule {
    readonly HeifDecoder: new () => { decode(bytes: Uint8Array): ReadonlyArray<HeifImage> };
  }

  export default function load(options: {
    readonly locateFile: () => string;
  }): HeifModule | Promise<HeifModule>;
}
