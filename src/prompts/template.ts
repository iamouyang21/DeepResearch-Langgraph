// def apply_prompt_template(
//   prompt_name: str, state: AgentState, configurable: Configuration = None
// ) -> list:
//   """
//   Apply template variables to a prompt template and return formatted messages.

import { BaseMessage, SystemMessage } from "@langchain/core/messages";
import fs from "fs";
import nunjucks from "nunjucks";
import path from "path";
import { Configuration } from "../config/config";
import { ReportStyle } from "../config/reportStyle";
import { GraphAnnotation } from "../graph/state";

export async function applyPromptTemplate(
  promptName: string,
  state: typeof GraphAnnotation.State,
  config: Configuration
) {
  // Prepare variables for Nunjucks rendering
  const reportStyle = String(
    (config as any)?.reportStyle ?? ReportStyle.ACADEMIC
  );
  const vars: Record<string, unknown> = {
    CURRENT_TIME: new Date().toISOString(),
    ...state,
    ...config,
    // aliases for snake_case placeholders in templates
    max_step_num: (config as any)?.maxStepNum,
    max_plan_iterations: (config as any)?.maxPlanIterations,
    max_search_results: (config as any)?.maxSearchResults,
    report_style: reportStyle,
    enable_deep_thinking: (config as any)?.enableDeepThinking,
  };

  const cwd = path.resolve();
  const filePath = path.resolve(cwd, `./src/prompts/${promptName}.md`);
  const rawTemplate = fs.readFileSync(filePath, "utf8");

  // Render with Nunjucks using {{ var }} and {% if %} etc. Disable autoescape for markdown.
  const env = new nunjucks.Environment(undefined, {
    autoescape: false,
    throwOnUndefined: false,
    trimBlocks: false,
    lstripBlocks: false,
  });
  const rendered = env.renderString(rawTemplate, vars);

  // 仅返回可被 LLM 正确序列化的 BaseMessage 列表
  const systemMessage = new SystemMessage(rendered);
  // 确保拼接后的类型为 BaseMessage[]
  const existingMessages = (state.messages ?? []) as BaseMessage[];
  return [systemMessage, ...existingMessages];
}
