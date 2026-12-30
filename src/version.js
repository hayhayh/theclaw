// The release this page runs, read from the ?v= that the import map puts on every module. Empty outside the site.
const v = new URL(import.meta.url).searchParams.get('v');
export const VERSION = v ? `v${v}` : '';
