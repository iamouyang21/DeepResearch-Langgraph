import { tool } from "@langchain/core/tools";
import z from "zod";

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const crawlTool = tool(
  async ({ url }: { url: string }) => {
    try {
      const res = await fetch(url);
      const html = await res.text();
      const text = stripHtml(html);
      return { url, crawled_content: text };
    } catch (error) {
      return `Error crawling ${url}: ${error}`;
    }
  },
  {
    name: "handoffToPlannerTool",
    description: "Handoff to planner agent to do plan.",
    schema: z.object({
      url: z.string().describe("The url to crawl."),
    }),
  }
);
