// import { ChatZhipuAI } from "@langchain/community/chat_models/zhipuai";
import { ChatDeepSeek } from "@langchain/deepseek";

export function getLLm(temperature: number = 0.95) {
  // return new ChatZhipuAI({
  //   model: "glm-4.5",
  //   temperature,
  //   zhipuAIApiKey: process.env.ZHIPUAI_API_KEY,
  // });

  return new ChatDeepSeek({
    apiKey: process.env.DEEP_SEEK_API_KEY,
    model: "deepseek-chat",
    // model: "deepseek-reasoner",
    temperature: temperature,
  });
}
