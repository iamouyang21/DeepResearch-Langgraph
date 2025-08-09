// def apply_prompt_template(
//   prompt_name: str, state: AgentState, configurable: Configuration = None
// ) -> list:
//   """
//   Apply template variables to a prompt template and return formatted messages.

import fs from "fs";
import path from "path";
import { GraphAnnotation } from "../graph/state";

export async function applyPromptTemplate(
  promptName: string,
  state: typeof GraphAnnotation.State
) {
  const stateVars = {
    CURRENT_TIME: new Date().toISOString(),
    ...state,
  };

  const __dirname = path.resolve();
  const filePath = path.resolve(__dirname, `./src/prompts/${promptName}.md`);

  const template = await fs.readFileSync(filePath, "utf8");
  const systemPrompt = template.replace(/{{(.*?)}}/g, (match, p1) => {
    return stateVars[p1] || match;
  });

  return [{ role: "system", content: systemPrompt }, ...state.messages];
}
