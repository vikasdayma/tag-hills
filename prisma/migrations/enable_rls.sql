-- ========================================================
-- BUSINESS OS — POSTGRESQL ROW-LEVEL SECURITY (RLS) POLICIES
-- Enforces strict multi-tenant boundary at the database level.
-- ========================================================

DO $$
DECLARE
    tbl text;
    tenant_tables text[] := ARRAY[
        'organization_memberships',
        'roles',
        'workspaces',
        'departments',
        'positions',
        'employees',
        'leave_requests',
        'crm_pipelines',
        'crm_companies',
        'crm_contacts',
        'crm_deals',
        'crm_activities',
        'crm_notes',
        'projects',
        'task_statuses',
        'tasks',
        'financial_accounts',
        'chart_of_accounts',
        'transactions',
        'customers',
        'vendors',
        'invoices',
        'payments',
        'expenses',
        'product_categories',
        'products',
        'warehouses',
        'stock_movements',
        'folders',
        'documents',
        'workbooks',
        'audit_events',
        'domain_events',
        'workflows',
        'notifications'
    ];
BEGIN
    FOREACH tbl IN ARRAY tenant_tables LOOP
        -- Enable and Force RLS
        EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE "public".%I FORCE ROW LEVEL SECURITY;', tbl);
        
        -- Drop existing policy if any
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON "public".%I;', tbl);
        
        -- Create tenant isolation policy with text casting for session setting
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON "public".%I ' ||
            'FOR ALL ' ||
            'USING ("organizationId"::text = NULLIF(current_setting(''app.current_organization_id'', true), '''')) ' ||
            'WITH CHECK ("organizationId"::text = NULLIF(current_setting(''app.current_organization_id'', true), ''''));',
            tbl
        );
        
        RAISE NOTICE 'Successfully enabled RLS on table: %', tbl;
    END LOOP;
END $$;
