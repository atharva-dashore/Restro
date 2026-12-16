/** Cache tags. Tenant ids only (tags are stored in plain text; no PII). */
export const restaurantTag = (restaurantId: string) => `restaurant:${restaurantId}`;
export const menuTag = (restaurantId: string) => `menu:${restaurantId}`;
export const teamTag = (restaurantId: string) => `team:${restaurantId}`;
export const tablesTag = (restaurantId: string) => `tables:${restaurantId}`;
