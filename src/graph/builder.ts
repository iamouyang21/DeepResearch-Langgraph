import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import {
  coderNode,
  coordinatorNode,
  humanFeedbackNode,
  plannerNode,
  reporterNode,
  researcherNode,
  researchTeamNode,
} from "./nodes";
import { GraphAnnotation } from "./state";

export function buildGraph() {
  const memory = new MemorySaver();
  const builder = buildBaseGraph();
  return builder.compile({
    checkpointer: memory,
  });
}

function continueToRunningResearchTeam(state: typeof GraphAnnotation.State) {
  const currentPlan = state.currentPlan;
  if (!currentPlan?.steps?.length) {
    return "planner";
  }
  if (currentPlan.steps.every((step) => !!step.executionRes)) {
    return "planner";
  }
  let activeStep;
  for (let step of currentPlan.steps) {
    if (!step.executionRes) {
      activeStep = step;
      break;
    }
  }
  if (!activeStep) {
    return "planner";
  }
  if (activeStep.stepType === "research") {
    return "researcher";
  }
  if (activeStep.stepType === "processing") {
    return "coder";
  }
  return "planner";
}

function buildBaseGraph() {
  const builder = new StateGraph(GraphAnnotation);

  builder
    .addNode("coordinator", coordinatorNode, {
      ends: ["planner", END],
    })
    .addNode("planner", plannerNode, {
      ends: ["human_feedback", "reporter"],
    })
    .addNode("human_feedback", humanFeedbackNode, {
      ends: ["planner", END],
    })
    .addNode("research_team", researchTeamNode)
    .addNode("researcher", researcherNode, {
      ends: ["research_team"],
    })
    .addNode("coder", coderNode, {
      ends: [END],
    })
    .addNode("reporter", reporterNode)
    .addEdge(START, "coordinator")
    .addConditionalEdges("research_team", continueToRunningResearchTeam, {
      planner: "planner",
      researcher: "researcher",
      coder: "coder",
    })
    .addEdge("reporter", END);

  return builder;
}
