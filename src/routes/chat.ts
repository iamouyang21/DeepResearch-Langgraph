import { Request, Response } from "express";
import { buildGraph } from "../graph/builder";

const graph = buildGraph();

export default function chatRouter(req: Request, res: Response) {
  const message = req.body.message;
}
