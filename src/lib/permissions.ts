/** Staff roles and what each may do. Pure: used by server checks and to hide UI. */
export type Role = "owner" | "manager" | "staff";

const RULES = {
  "restaurant.update": ["owner", "manager"],
  "menu.edit": ["owner", "manager"],
  "tables.edit": ["owner", "manager"],
  "team.manage": ["owner"],
  "orders.handle": ["owner", "manager", "staff"],
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof RULES;

export function can(role: Role, action: Action): boolean {
  return (RULES[action] as readonly Role[]).includes(role);
}

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", manager: "Manager", staff: "Staff" };
