/**
 * The photo the app bar was pressed for: one request, left for the day that shows it. The calendar listens to change
 * which day it shows; the day's photo row takes the request on its first drawing, or as it is told, and brings the photo
 * into view. A late read moves nothing.
 */
import type { LocalDate } from "./dates.ts";

export interface PhotoPlaceRequest {
  readonly date: LocalDate;
  readonly id: string;
}

export const askPhotoPlace: (request: PhotoPlaceRequest) => void = () => undefined;

/** The photo asked for on `date`, given once. */
export const takePhotoPlace: (date: LocalDate) => string | undefined = () => undefined;

/** `tell` hears each request as it is made; it takes nothing. Returns the way to stop. */
export const onPhotoPlaceAsked: (tell: (request: PhotoPlaceRequest) => void) => () => void =
  () => () =>
    undefined;
