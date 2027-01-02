/** What the mock server keeps for the `weather` plugin: the person's own place, their devices, and the notices they left. */
export interface WeatherMock {
  homeRegion?: string | undefined;
  /** The hour the person's day begins at (D65); a state kept before it was made has none, and the day begins at 6. */
  dayStart?: number;
  /** `login`: the login that last gave the address; a device kept before that was written has none. */
  devices: Array<{ id: string; endpoint: string; login?: string }>;
  /** The ids of the notices the person said to leave where they are. */
  dismissed: string[];
}

export const emptyWeather = (): WeatherMock => ({
  homeRegion: undefined,
  devices: [],
  dismissed: [],
});
