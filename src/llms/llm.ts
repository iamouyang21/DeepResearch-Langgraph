// import { ChatZhipuAI } from "@langchain/community/chat_models/zhipuai";
// import { ChatDeepSeek } from "@langchain/deepseek";

import { ChatOpenAI } from "@langchain/openai";

export function getLLm(temperature: number = 0.95) {
  // return new ChatZhipuAI({
  //   model: "glm-4.5",
  //   temperature,
  //   zhipuAIApiKey: process.env.ZHIPUAI_API_KEY,
  // });

  // return new ChatDeepSeek({
  //   apiKey: process.env.DEEP_SEEK_API_KEY,
  //   model: "deepseek-chat",
  //   // model: "deepseek-reasoner",
  //   temperature: temperature,
  // });

  return new ChatOpenAI({
    // 此处以qwen-plus为例，您可按需更换模型名称。模型列表：https://help.aliyun.com/zh/model-studio/getting-started/models
    // model: "qwen-max-latest",
    model: "qwen-turbo",
    temperature,
    apiKey: process.env.A_LI_BAI_LIAN_API_KEY,
    configuration: {
      baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    },
  });

  // return new ChatOpenAI({
  //   model: "glm-4.5",
  //   apiKey: process.env.ZHIPUAI_API_KEY,
  //   configuration: {
  //     baseURL: "https://open.bigmodel.cn/api/paas/v4",
  //     apiKey: process.env.ZHIPUAI_API_KEY,
  //   },
  // });
}
