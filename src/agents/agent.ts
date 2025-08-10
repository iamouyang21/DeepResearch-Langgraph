import { StructuredTool } from "@langchain/core/tools";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { Configuration } from "../config/config";
import { GraphAnnotation } from "../graph/state";
import { getLLm } from "../llms/llm";
import { applyPromptTemplate } from "../prompts/template";

export async function createAgent(
  name: string,
  tools: StructuredTool[],
  promptTemplate: string
) {
  return createReactAgent({
    name,
    llm: getLLm(),
    tools,
    prompt: async (state, config) => {
      const cfg = Configuration.fromRunnableConfig(config);
      return applyPromptTemplate(
        promptTemplate,
        state as typeof GraphAnnotation.State,
        cfg
      );
    },
  });
}
