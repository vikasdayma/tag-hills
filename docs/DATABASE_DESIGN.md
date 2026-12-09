# BUSINESS OS — DATABASE DESIGN & SCHEMA SPECIFICATION

## 1. Design Principles & Data Integrity Rules
1. **Primary Keys:** Standardized as UUID (`gen_random_uuid()` / `@default(uuid())`) across all tables.
2. **Multi-Tenancy:** Every tenant-bound entity has `organization_id UUID NOT NULL` indexed and linked with `ON DELETE CASCADE`.
3. **Monetary & Numeric Precision:** Stored as `Decimal(15, 4)` or `Decimal(12, 2)` to eliminate floating-point precision errors.
4. **Auditability:** `created_at` and `updated_at` timestamps on all business entities.
5. **Relational Constraints:** Unique constraints across `(organization_id, natural_key)` pairs (e.g. `(organization_id, employee_code)`, `(warehouse_id, product_id)`).

---

## 2. Entity Relational Model by Domain

### 2.1 Foundation & Identity
- `users`: `id`, `email`, `password_hash`, `name`, `avatar_url`, `status`, `created_at`, `updated_at`
- `organizations`: `id`, `name`, `slug` (unique), `logo_url`, `timezone`, `currency`, `status`, `created_at`, `updated_at`
- `organization_memberships`: `id`, `organization_id`, `user_id`, `status`, `created_at`, `updated_at` (Unique: `[organization_id, user_id]`)
- `roles`: `id`, `organization_id`, `name`, `description`, `is_system`, `created_at` (Unique: `[organization_id, name]`)
- `permissions`: `id`, `key` (unique, e.g. `employee.read`), `description`, `module`
- `role_permissions`: `role_id`, `permission_id` (Primary Key: `[role_id, permission_id]`)
- `user_roles`: `membership_id`, `role_id` (Primary Key: `[membership_id, role_id]`)
- `sessions`: `id`, `user_id`, `token_hash`, `ip_address`, `user_agent`, `expires_at`, `created_at`
- `api_keys`: `id`, `organization_id`, `created_by_id`, `name`, `key_hash`, `scopes_json`, `expires_at`, `created_at`

### 2.2 HR & People Operations
- `departments`: `id`, `organization_id`, `parent_department_id`, `name`, `code`, `manager_employee_id`, `created_at`
- `positions`: `id`, `organization_id`, `department_id`, `title`, `level`, `created_at`
- `employees`: `id`, `organization_id`, `user_id` (optional), `employee_code`, `first_name`, `last_name`, `email`, `phone`, `department_id`, `position_id`, `manager_id`, `hire_date`, `status`, `created_at` (Unique: `[organization_id, employee_code]`, `[organization_id, email]`)
- `attendance_records`: `id`, `organization_id`, `employee_id`, `work_date`, `check_in`, `check_out`, `status`, `notes`, `created_at` (Unique: `[employee_id, work_date]`)
- `leave_types`: `id`, `organization_id`, `name`, `code`, `paid`, `days_allowed`, `rules_json`, `created_at`
- `leave_balances`: `id`, `employee_id`, `leave_type_id`, `year`, `accrued`, `used`, `balance`, `created_at` (Unique: `[employee_id, leave_type_id, year]`)
- `leave_requests`: `id`, `organization_id`, `employee_id`, `leave_type_id`, `start_date`, `end_date`, `days_count`, `reason`, `status`, `approver_id`, `created_at`
- `performance_cycles`: `id`, `organization_id`, `name`, `start_date`, `end_date`, `status`, `created_at`
- `performance_reviews`: `id`, `cycle_id`, `employee_id`, `reviewer_id`, `rating`, `summary`, `status`, `created_at`
- `employee_goals`: `id`, `employee_id`, `title`, `description`, `metric`, `target`, `actual`, `status`, `due_date`, `created_at`
- `compensation_records`: `id`, `employee_id`, `effective_date`, `base_salary`, `currency`, `pay_frequency`, `reason`, `created_at`
- `employee_documents`: `id`, `employee_id`, `document_id`, `type`, `created_at`

### 2.3 CRM & Sales Pipeline
- `crm_companies`: `id`, `organization_id`, `name`, `industry`, `website`, `phone`, `owner_id`, `status`, `created_at`
- `crm_contacts`: `id`, `organization_id`, `company_id`, `first_name`, `last_name`, `email`, `phone`, `position`, `owner_id`, `created_at`
- `crm_leads`: `id`, `organization_id`, `company_id`, `contact_id`, `source`, `status`, `score`, `owner_id`, `created_at`
- `crm_pipelines`: `id`, `organization_id`, `name`, `is_default`, `created_at`
- `crm_stages`: `id`, `pipeline_id`, `name`, `position`, `probability`, `created_at`
- `crm_deals`: `id`, `organization_id`, `company_id`, `contact_id`, `pipeline_id`, `stage_id`, `owner_id`, `title`, `amount`, `currency`, `expected_close_date`, `status`, `created_at`
- `crm_activities`: `id`, `organization_id`, `type`, `subject`, `description`, `due_at`, `completed_at`, `owner_id`, `entity_type`, `entity_id`, `status`, `created_at`
- `crm_notes`: `id`, `organization_id`, `author_id`, `body`, `entity_type`, `entity_id`, `created_at`

### 2.4 Projects & Tasks
- `projects`: `id`, `organization_id`, `name`, `code`, `description`, `owner_id`, `status`, `start_date`, `end_date`, `budget`, `created_at` (Unique: `[organization_id, code]`)
- `project_members`: `project_id`, `employee_id`, `role`, `created_at` (Primary Key: `[project_id, employee_id]`)
- `task_statuses`: `id`, `organization_id`, `name`, `category`, `position`, `color`, `created_at`
- `tasks`: `id`, `organization_id`, `project_id`, `parent_task_id`, `title`, `description`, `assignee_id`, `status_id`, `priority`, `start_date`, `due_date`, `estimated_hours`, `created_at`
- `task_comments`: `id`, `task_id`, `author_id`, `body`, `created_at`
- `task_dependencies`: `task_id`, `depends_on_task_id`, `type`, `created_at` (Primary Key: `[task_id, depends_on_task_id]`)
- `time_entries`: `id`, `organization_id`, `employee_id`, `project_id`, `task_id`, `started_at`, `ended_at`, `duration_minutes`, `billable`, `notes`, `created_at`

### 2.5 Finance & Accounting
- `financial_accounts`: `id`, `organization_id`, `name`, `account_type`, `currency`, `balance`, `status`, `created_at`
- `chart_of_accounts`: `id`, `organization_id`, `code`, `name`, `account_type`, `parent_id`, `created_at` (Unique: `[organization_id, code]`)
- `transactions`: `id`, `organization_id`, `account_id`, `type`, `amount`, `currency`, `transaction_date`, `reference_type`, `reference_id`, `notes`, `created_at`
- `transaction_lines`: `id`, `transaction_id`, `chart_account_id`, `debit`, `credit`, `memo`
- `customers`: `id`, `organization_id`, `crm_company_id`, `name`, `tax_id`, `email`, `phone`, `billing_address_json`, `created_at`
- `vendors`: `id`, `organization_id`, `name`, `tax_id`, `email`, `phone`, `contact_json`, `created_at`
- `invoices`: `id`, `organization_id`, `customer_id`, `invoice_number`, `issue_date`, `due_date`, `status`, `subtotal`, `tax_amount`, `discount_amount`, `total_amount`, `currency`, `created_at` (Unique: `[organization_id, invoice_number]`)
- `invoice_lines`: `id`, `invoice_id`, `product_id`, `description`, `quantity`, `unit_price`, `tax_rate`, `line_total`
- `payments`: `id`, `organization_id`, `invoice_id`, `amount`, `currency`, `payment_date`, `payment_method`, `reference_number`, `status`, `created_at`
- `expenses`: `id`, `organization_id`, `employee_id`, `vendor_id`, `category_id`, `amount`, `currency`, `expense_date`, `status`, `receipt_document_id`, `description`, `created_at`
- `budgets`: `id`, `organization_id`, `name`, `fiscal_year`, `total_amount`, `status`, `created_at`
- `budget_lines`: `id`, `budget_id`, `department_id`, `chart_account_id`, `period_month`, `planned_amount`, `actual_amount`

### 2.6 Inventory & Warehousing
- `product_categories`: `id`, `organization_id`, `parent_id`, `name`, `slug`, `created_at`
- `products`: `id`, `organization_id`, `category_id`, `sku`, `name`, `description`, `unit_of_measure`, `cost_price`, `selling_price`, `is_active`, `created_at` (Unique: `[organization_id, sku]`)
- `warehouses`: `id`, `organization_id`, `code`, `name`, `address_json`, `is_active`, `created_at` (Unique: `[organization_id, code]`)
- `inventory_balances`: `id`, `warehouse_id`, `product_id`, `quantity_on_hand`, `quantity_reserved`, `reorder_point`, `updated_at` (Unique: `[warehouse_id, product_id]`)
- `stock_movements`: `id`, `organization_id`, `warehouse_id`, `product_id`, `movement_type`, `quantity`, `unit_cost`, `reference_type`, `reference_id`, `notes`, `created_at`
- `suppliers`: `id`, `organization_id`, `name`, `contact_json`, `payment_terms`, `created_at`
- `purchase_orders`: `id`, `organization_id`, `supplier_id`, `warehouse_id`, `po_number`, `order_date`, `expected_delivery_date`, `status`, `total_amount`, `created_at` (Unique: `[organization_id, po_number]`)
- `purchase_order_lines`: `id`, `purchase_order_id`, `product_id`, `quantity_ordered`, `quantity_received`, `unit_cost`, `line_total`

### 2.7 Documents & File Storage
- `folders`: `id`, `organization_id`, `parent_id`, `name`, `created_at`
- `documents`: `id`, `organization_id`, `folder_id`, `uploaded_by_id`, `name`, `mime_type`, `file_size`, `storage_key`, `checksum`, `created_at`, `updated_at`
- `document_versions`: `id`, `document_id`, `version_number`, `storage_key`, `checksum`, `file_size`, `created_by_id`, `created_at`
- `document_permissions`: `id`, `document_id`, `subject_type`, `subject_id`, `permission_level`, `created_at`
- `document_links`: `id`, `document_id`, `entity_type`, `entity_id`, `created_at`

### 2.8 Workspaces, Workbooks & Spreadsheet Engine
- `workspaces`: `id`, `organization_id`, `name`, `description`, `owner_id`, `created_at`
- `workbooks`: `id`, `organization_id`, `workspace_id`, `name`, `owner_id`, `provider` (default `univer`), `storage_key`, `current_version_id`, `created_at`, `updated_at`
- `sheets`: `id`, `workbook_id`, `name`, `position`, `visibility`, `provider_sheet_id`, `created_at`
- `workbook_members`: `id`, `workbook_id`, `user_id`, `permission_level`, `created_at` (Unique: `[workbook_id, user_id]`)
- `sheet_permissions`: `id`, `sheet_id`, `user_id`, `role_id`, `permission_level`
- `workbook_versions`: `id`, `workbook_id`, `version_number`, `storage_key`, `checksum`, `created_by_id`, `created_at`
- `workbook_comments`: `id`, `workbook_id`, `sheet_id`, `cell_reference`, `author_id`, `body`, `status`, `created_at`
- `workbook_named_ranges`: `id`, `workbook_id`, `sheet_id`, `name`, `range_reference`, `created_at`
- `workbook_data_sources`: `id`, `workbook_id`, `name`, `source_type`, `entity_type`, `query_config_json`, `writeback_policy`, `created_at`
- `workbook_data_bindings`: `id`, `data_source_id`, `sheet_id`, `range_reference`, `field_mapping_json`, `refresh_policy`, `created_at`
- `workbook_change_events`: `id`, `workbook_id`, `user_id`, `operation_type`, `payload_json`, `created_at`

### 2.9 Audit, Events, Webhooks & Automation
- `audit_events`: `id`, `organization_id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `request_id`, `ip_address`, `created_at`
- `domain_events`: `id`, `organization_id`, `event_type`, `aggregate_type`, `aggregate_id`, `payload_json`, `occurred_at`, `processed_at`
- `notifications`: `id`, `organization_id`, `recipient_user_id`, `type`, `title`, `body`, `data_json`, `read_at`, `created_at`
- `notification_preferences`: `id`, `user_id`, `event_type`, `channels_json`, `enabled`
- `webhook_endpoints`: `id`, `organization_id`, `url`, `secret_hash`, `events_json`, `is_active`, `created_at`
- `webhook_deliveries`: `id`, `endpoint_id`, `event_id`, `status`, `attempts`, `response_status`, `response_body`, `created_at`
- `workflows`: `id`, `organization_id`, `name`, `description`, `is_active`, `created_by_id`, `created_at`
- `workflow_triggers`: `id`, `workflow_id`, `trigger_type`, `config_json`
- `workflow_conditions`: `id`, `workflow_id`, `condition_type`, `rules_json`
- `workflow_actions`: `id`, `workflow_id`, `action_type`, `position`, `config_json`
- `workflow_runs`: `id`, `workflow_id`, `trigger_event_id`, `status`, `started_at`, `completed_at`, `error_log`
- `workflow_run_steps`: `id`, `run_id`, `action_id`, `status`, `input_json`, `output_json`, `error_message`, `executed_at`
- `workflow_secrets`: `id`, `organization_id`, `key`, `encrypted_value`, `created_at`

---

## 3. PostgreSQL Row-Level Security (RLS) Strategy
```sql
-- Enable RLS on all tenant-owned tables
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE workbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

-- Tenant Isolation Policy Example
CREATE POLICY tenant_isolation_policy ON employees
  FOR ALL
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);
```
