import { arrange } from "./layout";

self.onmessage = ({ data }: MessageEvent<Parameters<typeof arrange>>) => self.postMessage(arrange(...data));
