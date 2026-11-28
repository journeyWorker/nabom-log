import type { CommandDescription, Tool } from "@journeykit/atip";

const row = (left: string, right: string): string => `  ${left.padEnd(28)}${right}`;

const optionLine = (option: CommandDescription["options"][number]): string =>
  row(
    `--${option.name}${option.valueName === undefined ? "" : ` <${option.valueName}>`}`,
    option.help,
  );

/** The root `--help`: its first line points agents at `schema` (spec 4.4.2). */
export const topHelp = (tool: Tool): string =>
  [
    `${tool.name}: the command line of nabom-log. Agents: run \`${tool.name} schema --json\` or \`${tool.name} skills show\`.`,
    "",
    `Usage: ${tool.name} <command> [options]`,
    "",
    "Commands:",
    ...tool.listed.map((command) => {
      const { path, summary } = tool.describe(command);
      return row(path.join(" "), summary);
    }),
  ].join("\n");

export const groupHelp = (tool: Tool, group: string): string =>
  [
    `${tool.name} ${group}: ${tool.groups.find((candidate) => candidate.name === group)?.summary ?? ""}. Agents: run \`${tool.name} schema ${group} --json\` or \`${tool.name} skills show\`.`,
    "",
    "Commands:",
    ...tool.listed
      .map((command) => tool.describe(command))
      .filter((command) => command.path[0] === group)
      .map((command) => row(command.path.join(" "), command.summary)),
  ].join("\n");

export const commandHelp = (tool: Tool, command: CommandDescription): string => {
  const path = command.path.join(" ");
  return [
    `${tool.name} ${path}: ${command.summary}. Agents: run \`${tool.name} schema ${path} --json\` or \`${tool.name} skills show\`.`,
    "",
    `Usage: ${tool.name} ${path}${command.operands.map((operand) => ` <${operand.valueName}>`).join("")} [options]`,
    "",
    "Options:",
    ...command.options.map(optionLine),
  ].join("\n");
};
