import type { RunnableConfig } from "@langchain/core/runnables";

// Minimal Resource type used by configuration
export interface Resource {
  id?: string;
  type?: string;
  metadata?: Record<string, unknown>;
}

// Report style enum (extend as needed)
export enum ReportStyle {
  ACADEMIC = "ACADEMIC",
}

/**
 * Get the recursion limit from environment variable or use default.
 */
export function getRecursionLimit(defaultValue: number = 25): number {
  const rawPrimary = process.env.RECURSION_LIMIT;
  const rawFallback = process.env.AGENT_RECURSION_LIMIT;
  const envValueStr = rawPrimary ?? rawFallback ?? String(defaultValue);
  const parsed = Number.parseInt(envValueStr, 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    console.info(`Recursion limit set to: ${parsed}`);
    return parsed;
  }
  const rawEnv = rawPrimary ?? rawFallback;
  if (rawEnv != null) {
    console.warn(
      `RECURSION_LIMIT/AGENT_RECURSION_LIMIT value '${rawEnv}' (parsed as ${parsed}) is not a positive integer. Using default value ${defaultValue}.`
    );
  }
  return defaultValue;
}

export type MCPSettings = Record<string, unknown> | null;

export class Configuration {
  // Resources to be used for the research
  resources: Resource[] = [];
  // Maximum number of plan iterations
  maxPlanIterations: number = 1;
  // Maximum number of steps in a plan
  maxStepNum: number = 3;
  // Maximum number of search results
  maxSearchResults: number = 3;
  // MCP settings, including dynamic loaded tools
  mcpSettings: MCPSettings = null;
  // Report style
  reportStyle: string = ReportStyle.ACADEMIC;
  // Whether to enable deep thinking
  enableDeepThinking: boolean = false;

  constructor(init?: Partial<Configuration>) {
    if (init) {
      Object.assign(this, init);
    }
  }

  /**
   * Create a Configuration instance from a RunnableConfig.
   * - Pulls values from env using UPPER_SNAKE_CASE of field names when present
   * - Then falls back to config.configurable map
   */
  static fromRunnableConfig(config?: RunnableConfig | null): Configuration {
    const configurable = (config as any)?.configurable ?? {};

    // All configurable field names defined on Configuration
    const fieldNames: Array<keyof Configuration> = [
      "resources",
      "maxPlanIterations",
      "maxStepNum",
      "maxSearchResults",
      "mcpSettings",
      "reportStyle",
      "enableDeepThinking",
    ];

    const result = new Configuration();

    for (const name of fieldNames) {
      const envKey = String(name).toUpperCase();
      const envVal = process.env[envKey];
      let value: unknown = undefined;

      if (envVal != null) {
        // Parse by expected type
        switch (name) {
          case "maxPlanIterations":
          case "maxStepNum":
          case "maxSearchResults": {
            const parsed = Number.parseInt(envVal, 10);
            if (Number.isFinite(parsed)) value = parsed;
            break;
          }
          case "enableDeepThinking": {
            const lowered = envVal.trim().toLowerCase();
            value = lowered === "true" || lowered === "1";
            break;
          }
          case "resources": {
            try {
              value = JSON.parse(envVal) as Resource[];
            } catch {
              console.warn(
                `ENV ${envKey} is not valid JSON array; ignoring and falling back.`
              );
            }
            break;
          }
          case "mcpSettings": {
            try {
              value = JSON.parse(envVal) as MCPSettings;
            } catch {
              console.warn(`ENV ${envKey} is not valid JSON object; ignoring.`);
            }
            break;
          }
          case "reportStyle": {
            value = envVal;
            break;
          }
          default: {
            value = envVal;
          }
        }
      }

      if (value === undefined) {
        // Fallback to configurable map
        const cfgVal = (configurable as Record<string, unknown>)[
          name as string
        ];
        if (cfgVal !== undefined) {
          value = cfgVal;
        }
      }

      if (value !== undefined) {
        // Safe dynamic assignment
        (result as any)[name] = value;
      }
    }

    return result;
  }
}
