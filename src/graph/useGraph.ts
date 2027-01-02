import { useCallback, useEffect, useRef, useState } from "react";
import { exploreGraph, GraphError } from "../api/graphClient";
import type { CorpusId, GraphExploreResponse } from "../api/graphTypes";
import { STAGE, type arrange, type Places } from "./layout";
import { extend, graphFrom, MAX_PAPERS, roomFor, type PaperGraph } from "./model";

/** Enough to see a neighbourhood, and still few enough to read. */
const FIRST = 300;
const CLUSTERING = { layers: 3, include_labels: true };

type Settled = { key: string } & (
  | { status: "error"; error: GraphError }
  | { status: "ready"; graph: PaperGraph; places: Places }
);
export type GraphState = { status: "loading" } | Settled;

const asGraphError = (error: unknown) =>
  error instanceof GraphError ? error : new GraphError("unexpected", "The citation graph could not be shown.");

/** Runs `arrange` in a worker, because it would freeze the page on a phone for seconds. */
function place(signal: AbortSignal, graph: PaperGraph, old?: Places): Promise<Places> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./layout.worker.ts", import.meta.url), { type: "module" });
    const abort = () => end(() => reject(signal.reason));
    const end = (settle: () => void) => { signal.removeEventListener("abort", abort); worker.terminate(); settle(); };
    signal.addEventListener("abort", abort);
    worker.onmessage = ({ data }: MessageEvent<Places>) => end(() => resolve(data));
    worker.onerror = (event) => end(() => reject(event));
    worker.postMessage([graph, old, STAGE] satisfies Parameters<typeof arrange>);
  });
}

/** Loads the graph around the seeds, none while there are no seeds, and adds to it. */
export function useGraph(seeds: CorpusId[], hops: number, notify: (message: string) => void) {
  const key = `${seeds.join()}/${hops}`;
  const [settled, setSettled] = useState<Settled>();
  const [attempt, setAttempt] = useState(0);
  const [exploring, setExploring] = useState<CorpusId>();
  const state: GraphState = settled?.key === key ? settled : { status: "loading" };
  // Going back to a number of hops does not ask the server again, which allows only a few requests a minute.
  const answers = useRef(new Map<string, GraphExploreResponse>());
  const current = useRef<AbortController>(undefined);

  useEffect(() => {
    if (!seeds.length) return;
    const controller = current.current = new AbortController();
    async function load() {
      try {
        const answer = answers.current.get(key) ?? await exploreGraph(
          { seeds, k: hops, max_nodes: FIRST, ...CLUSTERING }, controller.signal);
        if (controller.signal.aborted) return;
        answers.current.set(key, answer);
        const graph = graphFrom(answer);
        setSettled({ status: "ready", key, graph, places: await place(controller.signal, graph) });
      } catch (error) {
        if (!controller.signal.aborted) setSettled({ status: "error", key, error: asGraphError(error) });
      }
    }
    setExploring(undefined);
    // The server draws one graph at a time for each person, so quick clicks on the hops send only the last.
    const timer = window.setTimeout(load, answers.current.has(key) ? 0 : 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, attempt]);

  /**
   * Adds the papers around one that is shown, or around a new one. Returns the paper as the graph lists it, or
   * undefined if that failed and the graph stays as it is.
   */
  const explore = useCallback(async (id: CorpusId): Promise<CorpusId | undefined> => {
    const controller = current.current;
    if (state.status !== "ready" || exploring || !controller) return;
    if (state.graph.papers.size >= MAX_PAPERS) {
      notify("The graph is full. Open another paper’s graph to go on.");
      return;
    }
    setExploring(id);
    try {
      // A graph keeps the clusters of its first answer that had papers, so later ones need no layers or names.
      const clustering = state.graph.papers.size ? { layers: 1, include_labels: false } : CLUSTERING;
      const answer = await exploreGraph(
        { seeds: [id], k: 1, max_nodes: roomFor(state.graph, id), ...clustering }, controller.signal);
      if (controller.signal.aborted) return;
      if (!answer.nodes.length) {
        notify("This paper isn’t in the citation data yet.");
        return;
      }
      // The server can answer with another listing of the same paper.
      const from = answer.provenance.seed_nodes[id] ?? id;
      const { graph, added } = extend(state.graph, answer, from);
      setSettled({ ...state, graph, places: await place(controller.signal, graph, state.places) });
      notify(added ? `${added} ${added === 1 ? "paper" : "papers"} added`
        : answer.provenance.nodes_truncated ? "The next papers are already in the graph. Expand again for more."
        : "All its papers are already in the graph");
      return from;
    } catch (error) {
      if (!controller.signal.aborted) notify(asGraphError(error).message);
    } finally {
      if (!controller.signal.aborted) setExploring(undefined);
    }
  }, [state, exploring, notify]);

  return { state, explore, exploring, retry: () => { setSettled(undefined); setAttempt((count) => count + 1); } };
}
