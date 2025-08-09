import { tool } from "@langchain/core/tools";
import { TavilySearch } from "@langchain/tavily";
import { z } from "zod";
import { loadYamlConfig } from "../config/loader";

export const handoffToPlannerTool = tool(() => {}, {
  name: "handoffToPlannerTool",
  description: "Handoff to planner agent to do plan.",
  schema: z.object({
    researchTopic: z
      .string()
      .describe("The topic of the research task to be handed off."),
    locale: z
      .string()
      .describe("The user's detected language locale (e.g., en-US, zh-CN)."),
  }),
});

async function getSearchConfig() {
  const config = await loadYamlConfig("conf.yaml");
  return config.SEARCH_ENGINE || {};
}

export async function getWebSearchTool(maxSearchResults: number) {
  const searchConfig = await getSearchConfig();
  const includeDomains = searchConfig.include_domains || [];
  const excludeDomains = searchConfig.exclude_domains || [];
  return new TavilySearch({
    name: "web_search",
    maxResults: maxSearchResults,
    includeRawContent: true,
    includeImages: true,
    includeImageDescriptions: true,
    includeDomains,
    excludeDomains,
  });
}
