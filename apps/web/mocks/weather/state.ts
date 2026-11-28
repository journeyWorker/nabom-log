/** What the mock server keeps for the `weather` plugin: the person's own place, their devices, and the notices they left. */
export interface WeatherMock {
  homeRegion: string | undefined;
  devices: Array<{ id: string; endpoint: string }>;
  /** The ids of the notices the person said to leave where they are. */
  dismissed: string[];
}

export const emptyWeather = (): WeatherMock => ({
  homeRegion: undefined,
  devices: [],
  dismissed: [],
});
