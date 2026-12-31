/**
 * What this Worker does not have is asked of the app's Worker, the origin behind the route: a file of the build before or
 * after this one while a deploy goes round, and the answer for a file that is gone. That answer is the app's (`404`,
 * `no-store`): the platform's own would take `immutable` from `_headers` and be kept for a year.
 */
export default {
  fetch: (request: Request): Promise<Response> => fetch(request),
} satisfies ExportedHandler;
