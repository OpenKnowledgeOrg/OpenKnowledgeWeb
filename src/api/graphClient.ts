import { GRAPH_ENABLED } from "../features";
import { AccessDenied, sessionFetch } from "../user";
import type { GraphExploreRequest, GraphExploreResponse } from "./graphTypes";

export class GraphError extends Error {
  constructor(
    readonly kind: "disabled" | "preview" | "access" | "unavailable" | "invalid" | "network" | "unexpected",
    message: string,
  ) {
    super(message);
  }
}

/** Explores the citations around the seeds. Sends nothing while `GRAPH_ENABLED` is false. */
export async function exploreGraph(request: GraphExploreRequest, signal: AbortSignal): Promise<GraphExploreResponse> {
  if (!GRAPH_ENABLED) throw new GraphError("disabled", "The citation graph isn’t available yet.");
  if (import.meta.env.MODE === "preview") {
    throw new GraphError("preview", "This preview isn’t connected to the citation graph.");
  }
  let response: Response;
  try {
    response = await sessionFetch("/api/v1/graph/explore", signal, request);
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof AccessDenied) throw new GraphError("access", error.message);
    throw new GraphError("network", "Check your connection and try again.");
  }
  if (response.status === 400) throw new GraphError("invalid", "Check the selected papers and settings, then try again.");
  if (response.status === 429) throw new GraphError("unavailable", "The citation graph is busy. Try again in a moment.");
  if (response.status === 504) {
    throw new GraphError("unavailable", "This graph took too long. Try again with fewer papers or hops.");
  }
  if (!response.ok) throw new GraphError("unavailable", "The citation graph is temporarily unavailable. Try again in a moment.");
  // The app validates the full response against the shared v1 schema.
  const graph: GraphExploreResponse | null = await response.json().catch(error => {
    if (signal.aborted) throw error;
    return null;
  });
  if (graph?.schema_version !== 1) {
    throw new GraphError("unexpected", "The citation graph has an unknown format. Reload the page and try again.");
  }
  if (!graph.provenance || ![graph.nodes, graph.edges, graph.hierarchy].every(Array.isArray)) {
    throw new GraphError("unexpected", "The citation graph returned an unreadable response.");
  }
  return graph;
}
