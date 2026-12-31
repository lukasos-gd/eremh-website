// Roles a member needs before applying. Its own table, made on first use, so no manual database step is needed.
export const FORM_RULES_TABLE = "CREATE TABLE IF NOT EXISTS app_form_rules (id TEXT PRIMARY KEY, roles TEXT NOT NULL)";
