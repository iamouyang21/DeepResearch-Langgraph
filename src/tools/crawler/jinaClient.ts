class JinaClient {
  async crawl(url: string, return_format: string) {
    const headers = {
      "Content-Type": "application/json",
      "X-Return-Format": return_format,
    };
    const JINA_API_KEY = process.env.JINA_API_KEY;
    if (JINA_API_KEY) {
      headers["Authorization"] = `Bearer ${JINA_API_KEY}`;
    } else {
      console.warn(
        "Jina API key is not set. Provide your own key to access a higher rate limit. See https://jina.ai/reader for more information."
      );
    }
    const body = {
      url,
    };
    const data = {
      url,
    };
    const response = await fetch("https://api.jina.ai/v1/crawl", {
      method: "POST",
      headers,
      body: JSON.stringify(data),
    });
    const result = await response.json();
    console.log("result", result);
    return result.text;
  }
}

export default JinaClient;
