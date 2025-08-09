import { z } from "zod";

const StepType = z.enum(["search", "process"]);

// Step 类型
const StepSchema = z.object({
  needSearch: z.boolean().optional(), // 可选项
  title: z.string(),
  description: z.string(),
  stepType: StepType, // 可根据需要改成 enum
  executionRes: z.string().optional(),
});

// Plan 类型
export const Plan = z.object({
  hasEnoughContext: z.boolean(),
  thought: z.string(),
  title: z.string(),
  steps: z
    .array(StepSchema)
    .default([])
    .describe("Research & Processing steps to get more context"),
});
