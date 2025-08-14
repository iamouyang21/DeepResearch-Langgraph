import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { Runnable, RunnableConfig } from "@langchain/core/runnables";
import { StructuredTool } from "@langchain/core/tools";
import { Command, interrupt } from "@langchain/langgraph";
import { createAgent } from "../agents/agent";
import { Configuration, getRecursionLimit } from "../config/config";
import { getLLm } from "../llms/llm";
import { Plan } from "../prompts/plannerModel";
import { applyPromptTemplate } from "../prompts/template";
import { getWebSearchTool, handoffToPlannerTool } from "../tools/common";
import { GraphAnnotation } from "./state";

export async function coordinatorNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
): Promise<Command> {
  const cfg = Configuration.fromRunnableConfig(config);
  let messages = await applyPromptTemplate("coordinator", state, cfg);

  const llm = getLLm().bindTools([handoffToPlannerTool]);
  const res = await llm.invoke(messages);

  console.log(res);

  let goto = "__end__";
  let locale;
  let researchTopic;

  if (res.tool_calls?.length) {
    goto = "planner";
    for (const toolCall of res.tool_calls) {
      if (toolCall.name !== "handoffToPlannerTool") {
        continue;
      }
      if (toolCall.args["researchTopic"] && toolCall.args["locale"]) {
        researchTopic = toolCall.args["researchTopic"];
        locale = toolCall.args["locale"];
        break;
      }
    }
  }
  messages = state.messages;

  if (res.content) {
    messages.push(
      new HumanMessage({
        content: res.content,
        name: "coordinator",
      })
    );
  }

  return new Command({
    goto,
    update: {
      messages,
      locale,
      researchTopic,
    },
  });
}

export async function plannerNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  const cfg = Configuration.fromRunnableConfig(config);
  let messages = await applyPromptTemplate("planner", state, cfg);
  const planIterations = state.planIterations ?? 0;

  if (planIterations >= cfg.maxPlanIterations) {
    return new Command({
      goto: "reporter",
    });
  }

  // 强约束：仅输出 JSON（camelCase）；如模型仍产出 snake_case/同义值，后续做本地规范化
  messages.push(
    new SystemMessage(
      "Return ONLY a single JSON object with camelCase keys matching: { hasEnoughContext: boolean; title: string; thought: string; steps: Array<{ title: string; description: string; stepType: 'search' | 'process'; needSearch: boolean; }> }. No markdown, no code fences."
    )
  );

  const llm = getLLm(0);
  const response = await llm.stream(messages);
  let fullResponse = "";
  for await (const chunk of response) {
    fullResponse += chunk.content;
  }
  console.log("ai", fullResponse);
  const raw =
    typeof fullResponse === "string"
      ? fullResponse
      : JSON.stringify(fullResponse);

  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error("Planner model did not return JSON or json code block.");
    return new Command({
      goto: "__end__",
      update: {
        messages: [new AIMessage({ content: fullResponse })],
      },
    });
  }

  const res = Plan.parse(parsed);
  console.log(res);
  if (res.hasEnoughContext) {
    return new Command({
      goto: "reporter",
      update: {
        messages: [
          new AIMessage({
            content: res?.toString(),
            name: "planner",
          }),
        ],
        currentPlan: res,
      },
    });
  } else {
    return new Command({
      goto: "human_feedback",
      update: {
        messages: [
          new AIMessage({
            content: res?.toString(),
            name: "planner",
          }),
        ],
        currentPlan: res,
      },
    });
  }
}

export async function humanFeedbackNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  const currentPlan = state.currentPlan;
  const feedback = await interrupt("Please Review the Plan.");
  if (feedback.includes("[edit_plan]")) {
    return new Command({
      goto: "planner",
      update: {
        messages: [
          new HumanMessage({
            content: feedback,
            name: "feedback",
          }),
        ],
      },
    });
  } else if (feedback.includes("[accepted]")) {
    console.log("Plan is accepted by user.");
  } else {
    throw new Error(`Interrupt value of ${feedback} is not supported.`);
  }
  let planIterations = state.planIterations ?? 0;
  planIterations++;
  let goto = "research_team";
  return new Command({
    goto,
    update: {
      currentPlan,
      planIterations,
    },
  });
}

export async function researchTeamNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  console.log("Research team is collaborating on tasks.");
}

export async function researcherNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  const cfg = Configuration.fromRunnableConfig(config);
  const maxResults = Number(cfg.maxSearchResults ?? 2);
  const tools = [await getWebSearchTool(maxResults)];
  return await setupAndExecuteAgentStep(state, config, "researcher", tools);
}

export async function coderNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  console.log("Coder is coding the code.");
}

async function setupAndExecuteAgentStep(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig,
  agentType: string,
  tools: StructuredTool[]
) {
  const agent = await createAgent(agentType, tools, agentType);
  return await executeAgentStep(state, agent, agentType, config);
}

async function executeAgentStep(
  state: typeof GraphAnnotation.State,
  agent: Runnable,
  agentName: string,
  config: RunnableConfig
) {
  const currentPlan = state.currentPlan;
  const title = currentPlan.title;
  const steps = currentPlan.steps;
  const completedSteps = [];
  let currentStep;
  for (const step of steps) {
    if (!step.executionRes) {
      currentStep = step;
      break;
    } else {
      completedSteps.push(step);
    }
  }
  if (!currentStep) {
    console.warn("No more steps to execute.");
    return new Command({
      goto: "research_team",
    });
  }
  let completeInfo = "";
  if (completedSteps.length > 0) {
    completeInfo += "# Completed Research Steps\n\n";
    completedSteps.forEach((step, i) => {
      completeInfo += `## Completed Step ${i + 1}: ${step.title}\n\n`;
      completeInfo += `<finding>\n${step.executionRes}\n</finding>\n\n`;
    });
  }
  const agentInput = {
    messages: [
      new HumanMessage({
        content: `
        # Research Topic\n\n${title}\n\n${completeInfo}# Current Step\n\n## Title\n\n${currentStep.title}\n\n## Description\n\n${currentStep.description}\n\n## Locale\n\n${state.locale}`,
      }),
    ],
  };
  agentInput.messages.push(
    new HumanMessage({
      content: `
      IMPORTANT: DO NOT include inline citations in the text. Instead, track all sources and include a References section at the end using link reference format. Include an empty line between each citation for better readability. Use this format for each reference:\n- [Source Title](URL)\n\n- [Another Source](URL)`,
      name: "system",
    })
  );
  const recursionLimit = getRecursionLimit(25);
  const res = await agent.invoke(agentInput, {
    recursionLimit,
  });
  const resContent = (res as any).messages[(res as any).messages.length - 1]
    .content;
  currentStep.executionRes = resContent;
  console.log(res);
  return new Command({
    goto: "research_team",
    update: {
      messages: [
        new HumanMessage({
          content: resContent,
          name: agentName,
        }),
      ],
      observations: [resContent],
    },
  });
}

export async function reporterNode(
  state: typeof GraphAnnotation.State,
  config: RunnableConfig
) {
  const cfg = Configuration.fromRunnableConfig(config);
  const currentPlan = state.currentPlan;
  const observations = state.observations ?? [];
  const input = {
    messages: [
      new HumanMessage({
        content: `
        # Research Requirements\n\n## Task\n\n${currentPlan.title}\n\n## Description\n\n${currentPlan.thought}\n\n## Locale\n\n${state.locale}
        `,
      }),
    ],
    locale: state.locale,
  };
  const invokeMessages = await applyPromptTemplate(
    "reporter",
    input as typeof GraphAnnotation.State,
    cfg
  );
  invokeMessages.push(
    new HumanMessage({
      content:
        "IMPORTANT: Structure your report according to the format in the prompt. Remember to include:\n\n1. Key Points - A bulleted list of the most important findings\n2. Overview - A brief introduction to the topic\n3. Detailed Analysis - Organized into logical sections\n4. Survey Note (optional) - For more comprehensive reports\n5. Key Citations - List all references at the end\n\nFor citations, DO NOT include inline citations in the text. Instead, place all citations in the 'Key Citations' section at the end using the format: `- [Source Title](URL)`. Include an empty line between each citation for better readability.\n\nPRIORITIZE USING MARKDOWN TABLES for data presentation and comparison. Use tables whenever presenting comparative data, statistics, features, or options. Structure tables with clear headers and aligned columns. Example table format:\n\n| Feature | Description | Pros | Cons |\n|---------|-------------|------|------|\n| Feature 1 | Description 1 | Pros 1 | Cons 1 |\n| Feature 2 | Description 2 | Pros 2 | Cons 2 |",
      name: "system",
    })
  );

  if (observations.length > 0) {
    for (const observation of observations) {
      invokeMessages.push(
        new HumanMessage({
          content: `Below are some observations for the research task:\n\n${observation}`,
          name: "observation",
        })
      );
    }
  }

  const res = await getLLm().invoke(invokeMessages);
  const resContent = (res as any).content;
  console.log("resContent", resContent);
  return {
    finalReport: resContent,
  };
}
