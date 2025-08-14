import {
  AIMessageChunk,
  BaseMessage,
  ToolMessageChunk,
} from "@langchain/core/messages";
import { Command, StreamMode } from "@langchain/langgraph";
import { Request, Response } from "express";
import { getRecursionLimit } from "../config/config";
import { buildGraph } from "../graph/builder";
import { streamingResponse } from "../utils/streamingResponse";

type TripleChunk = [string[], StreamMode, any];

const graph = buildGraph();

// Helper function to create event objects
function _makeEvent(eventType: string, data: Record<string, any>) {
  return {
    event: eventType,
    data,
  };
}

export default function chatRouter(req: Request, res: Response) {
  try {
    const stream = streamingResponse(() =>
      astreamWorkflowGenerator({
        messages: req.body.messages || [
          {
            role: "user",
            content: "LLM的深度具体是如何实现的？",
          },
        ],
        threadId: req.body.thread_id || "default-thread",
        resources: req.body.resources || [],
        maxPlanIterations: req.body.max_plan_iterations || 3,
        maxStepNum: req.body.max_step_num || 10,
        maxSearchResults: req.body.max_search_results || 5,
        autoAcceptedPlan: req.body.auto_accepted_plan || false,
        interruptFeedback: req.body.interrupt_feedback || "",
        mcpSettings: req.body.mcp_settings || {},
        enableBackgroundInvestigation:
          req.body.enable_background_investigation || false,
        reportStyle: req.body.report_style || "academic",
        enableDeepThinking: req.body.enable_deep_thinking || false,
      })
    );

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");

    // Handle stream errors
    stream.on("error", (error) => {
      console.error("Stream error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    });

    stream.pipe(res);
  } catch (error) {
    console.error("Router error:", error);
    res.status(500).json({ error: "Failed to initialize stream" });
  }
}

async function* astreamWorkflowGenerator({
  messages,
  threadId,
  resources,
  maxPlanIterations,
  maxStepNum,
  maxSearchResults,
  autoAcceptedPlan,
  interruptFeedback,
  mcpSettings,
  enableBackgroundInvestigation,
  reportStyle,
  enableDeepThinking,
}: {
  messages: any[];
  threadId: string;
  resources: any[];
  maxPlanIterations: number;
  maxStepNum: number;
  maxSearchResults: number;
  autoAcceptedPlan: boolean;
  interruptFeedback: string;
  mcpSettings: any;
  enableBackgroundInvestigation: boolean;
  reportStyle: string;
  enableDeepThinking: boolean;
}) {
  let input_: any = {
    messages,
    planIterations: 0,
    finalReport: "",
    currentPlan: null,
    observations: [],
    autoAcceptedPlan,
    enableBackgroundInvestigation,
    researchTopic:
      messages.length > 0 ? messages[messages.length - 1]["content"] : "",
  };
  console.log("autoAcceptedPlan", autoAcceptedPlan);
  console.log("interruptFeedback", interruptFeedback);
  if (!autoAcceptedPlan && interruptFeedback) {
    let resumeMsg = `[${interruptFeedback}]`;
    // add the last message to the resume message
    if (messages.length > 0) {
      resumeMsg += ` ${messages[messages.length - 1]["content"]}`;
    }
    // input_ = { resume: resumeMsg }; // Command equivalent
    input_ = new Command({
      resume: resumeMsg,
    });
  }

  console.log("input_", input_);

  const stream = graph.stream(input_, {
    configurable: {
      thread_id: threadId,
      resources,
      maxPlanIterations,
      maxStepNum,
      maxSearchResults,
      mcpSettings,
      reportStyle,
      enableDeepThinking,
      recursionLimit: getRecursionLimit(),
    },
    streamMode: ["messages", "updates"],
    subgraphs: true,
  });

  try {
    // Await the stream promise first, then iterate
    const streamResult = await stream;
    for await (const chunk of streamResult as unknown as AsyncIterable<TripleChunk>) {
      // if (!Array.isArray(chunk) || chunk.length < 3) {
      //   continue;
      // }
      const agent = chunk[0];
      const streamMode = chunk[1];
      const eventData = chunk[2];

      console.log("chunk", JSON.stringify(eventData, null, 2));
      if (streamMode === "updates") {
        if (eventData?.__interrupt__) {
          yield _makeEvent("interrupt", {
            threadId,
            id: eventData["__interrupt__"][0].id,
            role: "assistant",
            content: eventData["__interrupt__"][0].value,
            finish_reason: "interrupt",
            options: [
              { text: "Edit plan", value: "edit_plan" },
              { text: "Start research", value: "accepted" },
            ],
          });
        } else {
          yield _makeEvent("updates", {
            threadId,
            data: eventData,
          });
        }
      }

      const messageChunk = eventData[0] as BaseMessage;

      let agentName = "planner";

      if (agent?.length > 0) {
        const firstAgent = agent[0];
        const firstAgentArray = firstAgent.split(":");
        agentName =
          firstAgentArray.length > 1 ? firstAgentArray[0] : firstAgent;
      }

      const eventStreamMessage = {
        thread_id: threadId,
        agent: agentName,
        id: messageChunk?.lc_kwargs?.id,
        role: "assistant",
        content: messageChunk?.lc_kwargs?.content,
      };

      if (messageChunk?.additional_kwargs?.reasoning_content) {
        eventStreamMessage["reasoning_content"] =
          messageChunk.additional_kwargs.reasoning_content;
      }

      if (messageChunk?.response_metadata?.finish_reason) {
        eventStreamMessage["finish_reason"] =
          messageChunk.response_metadata.finish_reason;
      }

      if (messageChunk instanceof ToolMessageChunk) {
        eventStreamMessage["tool_call_id"] = messageChunk.tool_call_id;
        yield _makeEvent("tool_call_result", eventStreamMessage);
      } else if (messageChunk instanceof AIMessageChunk) {
        if (messageChunk.tool_calls?.length) {
          eventStreamMessage["tool_calls"] = messageChunk.tool_calls;
          eventStreamMessage["tool_call_chunks"] =
            messageChunk.lc_kwargs.tool_call_chunks;
          yield _makeEvent("tool_calls", eventStreamMessage);
        } else if (messageChunk.lc_kwargs.tool_call_chunks?.length) {
          eventStreamMessage["tool_call_chunks"] =
            messageChunk.lc_kwargs.tool_call_chunks;
          yield _makeEvent("tool_call_chunks", eventStreamMessage);
        } else {
          yield _makeEvent("message_chunk", eventStreamMessage);
        }
      }
    }
  } catch (error) {
    console.error("Error in workflow generator:", error);
    yield _makeEvent("error", {
      threadId,
      error: error instanceof Error ? error.message : "Unknown error occurred",
    });
  }
}
