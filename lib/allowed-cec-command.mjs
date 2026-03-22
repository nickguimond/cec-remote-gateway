const allowedCecCommands = new Set(["as", "is", "standby"]);

export const parseAllowedCecCommand = (command) => {
  if (typeof command !== "string") {
    return null;
  }
  const trimmed = command.trim();
  return allowedCecCommands.has(trimmed) ? trimmed : null;
};

export const toCecStdinLine = (
  parsedCommand,
  { standbyLogicalAddress = "0" } = {},
) => {
  if (parsedCommand === "standby") {
    return `standby ${standbyLogicalAddress}`;
  }
  return parsedCommand;
};
