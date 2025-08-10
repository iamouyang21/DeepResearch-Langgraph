// def apply_prompt_template(
//   prompt_name: str, state: AgentState, configurable: Configuration = None
// ) -> list:
//   """
//   Apply template variables to a prompt template and return formatted messages.

import { BaseMessage, SystemMessage } from "@langchain/core/messages";
import fs from "fs";
import Mustache from "mustache";
import path from "path";
import { Configuration } from "../config/config";
import { GraphAnnotation } from "../graph/state";

export async function applyPromptTemplate(
  promptName: string,
  state: typeof GraphAnnotation.State,
  config: Configuration
) {
  // Disable HTML escaping to preserve markdown and symbols
  Mustache.escape = (text: string) => text;

  // Prepare variables for mustache rendering
  const vars: Record<string, unknown> = {
    CURRENT_TIME: new Date().toISOString(),
    ...state,
    ...config,
  };

  const cwd = path.resolve();
  const filePath = path.resolve(cwd, `./src/prompts/${promptName}.md`);
  const rawTemplate = fs.readFileSync(filePath, "utf8");

  // Render with mustache using {{ var }} or {{ config.field }}
  const rendered = Mustache.render(rawTemplate, vars);

  // 仅返回可被 LLM 正确序列化的 BaseMessage 列表
  const systemMessage = new SystemMessage(rendered);
  // 确保拼接后的类型为 BaseMessage[]
  const existingMessages = (state.messages ?? []) as BaseMessage[];
  return [systemMessage, ...existingMessages];
}
