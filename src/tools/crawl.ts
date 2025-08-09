import { tool } from "@langchain/core/tools";
import z from "zod";

export const crawlTool = tool(
  ({ url }: { url: string }) => {
    try {
      const crawler = Crawler();
      const article = crawler.crawl(url);
      return { url: url, crawled_content: article.to_markdown() };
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
