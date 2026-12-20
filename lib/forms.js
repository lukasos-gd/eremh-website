// The ticket forms. Keep this in step with TICKET_FORMS in the bot (cogs/tickets.py); the bot checks the answers again anyway.
export const TICKET_CATEGORIES = {
  support: { label: "General Support", fields: [{ label: "Reason", max: 1000, long: true, hint: "What do you need help with?" }] },
  report: { label: "Report a Player", fields: [
    { label: "Player's discord/roblox username", max: 100, hint: "Their username" },
    { label: "What did they do?", max: 1000, long: true, hint: "Describe what happened" }] },
  appeal: { label: "Ban/Punishment Appeal", fields: [
    { label: "Discord/Roblox username", max: 100, hint: "Your username" },
    { label: "What did you do?", max: 1000, long: true, hint: "Describe what happened" },
    { label: "What punishment did you get?", max: 500, long: true, hint: "For example: a ban, a kick or a warning" }] },
  other: { label: "Something Else", fields: [{ label: "Reason", max: 1000, long: true, hint: "What do you need?" }] },
  partnerships: { label: "Partnerships", fields: [
    { label: "Your member count (excluding bots)", max: 50, hint: "For example: 1500" },
    { label: "Your server's invite link", max: 200, hint: "https://discord.gg/yourinvite" }] },
};
