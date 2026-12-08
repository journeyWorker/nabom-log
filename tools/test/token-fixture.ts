export const TOKEN_FIXTURE = [
  `:root {
  --stone-200: oklch(0.9 0 0);
  --stone-300: oklch(0.8 0 0);
  --stone-400: oklch(0.7 0 0);
  --stone-500: oklch(0.55 0 0);
  --stone-600: oklch(0.4 0 0);
  --stone-700: oklch(0.3 0 0);
  --stone-900: oklch(0 0 0);
  --green-200: oklch(0.9 0 0);
  --green-300: oklch(0.83 0 0);
  --green-400: oklch(0.65 0 0);
  --red-500: oklch(0.64 0.205 26);
  --blue-700: oklch(0.3 0 0);
}
`,
  `:root {
  --background: oklch(1 0 0);
  --muted-foreground: var(--stone-600);
  --primary: var(--green-400);
  --primary-foreground: var(--stone-900);
  --primary-text: var(--stone-900);
  --holiday: var(--stone-300);
  --selected: var(--stone-200);
  --input: var(--stone-500);
  --ring: var(--stone-500);
}
.dark {
  --background: oklch(0 0 0);
  --muted-foreground: var(--stone-400);
  --primary: var(--green-400);
  --primary-foreground: var(--stone-900);
  --primary-text: var(--stone-400);
  --holiday: var(--stone-300);
  --selected: var(--stone-200);
  --input: var(--stone-500);
  --ring: var(--green-400);
}
`,
  "",
] as const;
