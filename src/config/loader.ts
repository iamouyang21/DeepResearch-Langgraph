import fs from "fs";
import yaml from "yaml";

const configCache = {};

export async function loadYamlConfig(filePath: string) {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  if (configCache[filePath]) {
    return configCache[filePath];
  }
  const content = fs.readFileSync(filePath, "utf-8");
  const config = yaml.parse(content);
  configCache[filePath] = config;
  return config;
}
