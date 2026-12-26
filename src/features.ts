/** The backend serves no citation graph yet. While this is false, nothing leads to it. */
export const GRAPH_ENABLED: boolean = false;

/** Its own document. The build puts a copy of `index.html` there. */
export const PRIVACY_URL = `${import.meta.env.BASE_URL}privacy/`;

/** The library's own address, part of the app. The build puts a copy of `index.html` there too. */
export const LIBRARY_URL = `${import.meta.env.BASE_URL}library/`;
