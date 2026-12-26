/** The backend serves no citation graph yet. While this is false, nothing leads to it. */
export const GRAPH_ENABLED: boolean = false;

/** The Communities tab. The backend serves no communities yet. While this is false, nothing leads to it. */
export const COMMUNITIES_ENABLED: boolean = false;

// Controls the server has no data for yet. True shows one again. Connecting it to the search comes on top.
/** The sliders Min Score, Semantic Sim and Citation Weight. */
export const RANKING_SLIDERS: boolean = false;
export const ARCHETYPE_FILTER: boolean = false;
export const PEER_REVIEW_FILTER: boolean = false;
/** "Semantic Similarity" in the sort menu. */
export const SEMANTIC_SORT: boolean = false;

/** Its own document. The build puts a copy of `index.html` there. */
export const PRIVACY_URL = `${import.meta.env.BASE_URL}privacy/`;

/** The library's own address, part of the app. The build puts a copy of `index.html` there too. */
export const LIBRARY_URL = `${import.meta.env.BASE_URL}library/`;

/** Every author's page, which has the author ID after the "#". The build's copy tells search engines not to list it. */
export const AUTHOR_URL = `${import.meta.env.BASE_URL}author/`;
