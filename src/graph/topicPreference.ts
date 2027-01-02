import { topicNames, type TopicNames } from "./model";

const KEY = "ok-graph-topic-names";

export function savedTopicNames(): TopicNames {
  try {
    return topicNames(localStorage.getItem(KEY));
  } catch {
    return "short";
  }
}

export function saveTopicNames(names: TopicNames) {
  try {
    localStorage.setItem(KEY, names);
  } catch {
    // The selection still holds for this page.
  }
}
