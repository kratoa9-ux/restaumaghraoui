export type MigrationReport = {
  dryRun: boolean;
  inspected: {
    restaurants: number;
    users: number;
    categories: number;
    items: number;
    orders: number;
  };
  planned: {
    restaurantsUpdated: number;
    publicStorefrontsUpserted: number;
    membersCreated: number;
    menuCategoriesUpserted: number;
    menuItemsUpserted: number;
    ordersNormalized: number;
    usersRoleStripped: number;
  };
  skippedIdempotent: number;
  conflicts: string[];
  operations: Array<{ type: string; path: string; data?: Record<string, unknown> }>;
};

export function planCanonicalMigration(
  snapshot: Record<string, unknown>,
  nowValue?: string
): MigrationReport;
