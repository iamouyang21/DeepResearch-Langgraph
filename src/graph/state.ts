import { BaseMessage } from "@langchain/core/messages";
import { Annotation } from "@langchain/langgraph";
import { z } from "zod";
import { Plan } from "../prompts/plannerModel";

export const GraphAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
  }),
  researchTopic: Annotation<string>,
  currentPlan: Annotation<z.infer<typeof Plan>>,
  locale: Annotation<string>,
  planIterations: Annotation<number>,
  finalReport: Annotation<string>,
  observations: Annotation<string[]>({
    reducer: (x, y) => x.concat(y),
  }),
});
