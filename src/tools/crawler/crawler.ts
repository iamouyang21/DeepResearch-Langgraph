import JinaClient from "./jinaClient";

class Crawler {
  crawl(url: string) {
    const jinaClient = new JinaClient();
    const html = jinaClient.crawl(url, "html");
    return html;
  }
}

export default Crawler;
