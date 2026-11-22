-- =====================================================================
--  ERP GENÉRICO - ESTRUCTURA DE BASE DE DATOS (PostgreSQL 13+)
--  Regla global: TODAS las tablas incluyen created_at.
--  Las tablas "maestras" y documentos incluyen además updated_at
--  (mantenido automáticamente por un trigger al final del script).
--
--  Módulos:
--   1. Geografía y monedas
--   2. Empresas, sucursales, configuración, numeración
--   3. Seguridad (usuarios, roles, permisos, auditoría)
--   4. Contabilidad base (ejercicios, plan de cuentas, diarios, bancos)
--   5. Impuestos, condiciones/medios de pago, unidades de medida
--   6. Socios de negocio (clientes / proveedores)
--   7. Productos y listas de precios
--   8. Recursos humanos
--   9. Inventario y almacenes
--  10. CRM
--  11. Contabilidad (asientos, presupuestos, activos fijos)
--  12. Compras
--  13. Ventas y POS
--  14. Logística
--  15. Facturación y pagos
--  16. Conciliación bancaria
--  17. Manufactura
--  18. Proyectos y partes de horas
--  19. Nómina y gastos
--  20. Transversales (adjuntos, notas, etiquetas, aprobaciones, notificaciones)
--  21. Claves foráneas diferidas, triggers e índices
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- Función genérica para updated_at
-- ---------------------------------------------------------------------
CREATE
OR REPLACE FUNCTION set_updated_at () RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- 1. GEOGRAFÍA Y MONEDAS
-- =====================================================================
CREATE TABLE
    countries (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        iso_code VARCHAR(3) NOT NULL UNIQUE,
        NAME VARCHAR(120) NOT NULL,
        phone_code VARCHAR(10),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    states (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        country_id BIGINT NOT NULL REFERENCES countries (id),
        code VARCHAR(20),
        NAME VARCHAR(120) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    cities (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        state_id BIGINT NOT NULL REFERENCES states (id),
        NAME VARCHAR(120) NOT NULL,
        postal_code VARCHAR(20),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    currencies (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code VARCHAR(3) NOT NULL UNIQUE,
        NAME VARCHAR(80) NOT NULL,
        symbol VARCHAR(10),
        decimals SMALLINT NOT NULL DEFAULT 2,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    exchange_rates (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        rate_date DATE NOT NULL,
        rate NUMERIC(18, 8) NOT NULL, -- unidades de moneda por 1 unidad de moneda base
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (currency_id, rate_date)
    );

-- =====================================================================
-- 2. EMPRESAS, SUCURSALES, CONFIGURACIÓN
-- =====================================================================
CREATE TABLE
    companies (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        legal_name VARCHAR(200) NOT NULL,
        trade_name VARCHAR(200),
        tax_id VARCHAR(50),
        email VARCHAR(150),
        phone VARCHAR(50),
        website VARCHAR(200),
        address TEXT,
        city_id BIGINT REFERENCES cities (id),
        country_id BIGINT REFERENCES countries (id),
        postal_code VARCHAR(20),
        base_currency_id BIGINT NOT NULL REFERENCES currencies (id),
        fiscal_year_start_month SMALLINT NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
        logo_url TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    branches (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        address TEXT,
        city_id BIGINT REFERENCES cities (id),
        phone VARCHAR(50),
        email VARCHAR(150),
        is_main BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    settings (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id), -- NULL = configuración global
        module VARCHAR(50),
        KEY VARCHAR(100) NOT NULL,
        VALUE TEXT,
        value_type VARCHAR(20) NOT NULL DEFAULT 'string' CHECK (
            value_type IN ('string', 'number', 'boolean', 'json', 'date')
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, KEY)
    );

-- Numeración de documentos (facturas, pedidos, etc.)
CREATE TABLE
    document_sequences (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        document_type VARCHAR(50) NOT NULL, -- 'sales_order','invoice','purchase_order',...
        prefix VARCHAR(20),
        suffix VARCHAR(20),
        next_number BIGINT NOT NULL DEFAULT 1,
        padding SMALLINT NOT NULL DEFAULT 6,
        reset_period VARCHAR(10) NOT NULL DEFAULT 'never' CHECK (reset_period IN ('never', 'yearly', 'monthly')),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 3. SEGURIDAD
-- =====================================================================
CREATE TABLE
    users (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        default_company_id BIGINT REFERENCES companies (id),
        username VARCHAR(80) NOT NULL UNIQUE,
        email VARCHAR(150) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(200) NOT NULL,
        phone VARCHAR(50),
        LANGUAGE VARCHAR(10) NOT NULL DEFAULT 'es',
        timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
        avatar_url TEXT,
        employee_id BIGINT, -- FK diferida a employees
        is_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    roles (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        description TEXT,
        is_system BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, NAME)
    );

CREATE TABLE
    permissions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code VARCHAR(100) NOT NULL UNIQUE, -- ej: 'sales.order.create'
        module VARCHAR(50) NOT NULL,
        description TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    role_permissions (
        role_id BIGINT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
        permission_id BIGINT NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (role_id, permission_id)
    );

CREATE TABLE
    user_roles (
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        role_id BIGINT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, role_id, company_id)
    );

CREATE TABLE
    user_branches (
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        branch_id BIGINT NOT NULL REFERENCES branches (id) ON DELETE CASCADE,
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, branch_id)
    );

CREATE TABLE
    user_sessions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        token_hash VARCHAR(255) NOT NULL UNIQUE,
        ip_address VARCHAR(45),
        user_agent TEXT,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    api_keys (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        user_id BIGINT REFERENCES users (id),
        NAME VARCHAR(100) NOT NULL,
        key_hash VARCHAR(255) NOT NULL UNIQUE,
        scopes TEXT,
        expires_at TIMESTAMPTZ,
        last_used_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    audit_logs (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id),
        user_id BIGINT REFERENCES users (id),
        ACTION VARCHAR(20) NOT NULL CHECK (
            ACTION IN (
                'create',
                'update',
                'delete',
                'login',
                'logout',
                'export',
                'other'
            )
        ),
        table_name VARCHAR(100),
        record_id BIGINT,
        old_values JSONB,
        new_values JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 4. CONTABILIDAD BASE
-- =====================================================================
CREATE TABLE
    banks (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        country_id BIGINT REFERENCES countries (id),
        NAME VARCHAR(150) NOT NULL,
        swift_code VARCHAR(20),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    fiscal_years (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(50) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, NAME),
        CHECK (end_date > start_date)
    );

CREATE TABLE
    fiscal_periods (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        fiscal_year_id BIGINT NOT NULL REFERENCES fiscal_years (id),
        NAME VARCHAR(50) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (end_date >= start_date)
    );

CREATE TABLE
    chart_of_accounts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        parent_id BIGINT REFERENCES chart_of_accounts (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(200) NOT NULL,
        account_type VARCHAR(20) NOT NULL CHECK (
            account_type IN (
                'asset',
                'liability',
                'equity',
                'income',
                'expense',
                'cost'
            )
        ),
        normal_balance VARCHAR(6) NOT NULL DEFAULT 'debit' CHECK (normal_balance IN ('debit', 'credit')),
        is_postable BOOLEAN NOT NULL DEFAULT TRUE, -- acepta movimientos
        is_reconcilable BOOLEAN NOT NULL DEFAULT FALSE,
        currency_id BIGINT REFERENCES currencies (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    journals (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(20) NOT NULL,
        NAME VARCHAR(100) NOT NULL,
        journal_type VARCHAR(15) NOT NULL CHECK (
            journal_type IN (
                'sales',
                'purchase',
                'cash',
                'bank',
                'payroll',
                'general',
                'inventory'
            )
        ),
        default_account_id BIGINT REFERENCES chart_of_accounts (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    cost_centers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        parent_id BIGINT REFERENCES cost_centers (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

-- Cuentas bancarias propias de la empresa
CREATE TABLE
    bank_accounts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        bank_id BIGINT REFERENCES banks (id),
        account_name VARCHAR(150) NOT NULL,
        account_number VARCHAR(60) NOT NULL,
        iban VARCHAR(40),
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        gl_account_id BIGINT REFERENCES chart_of_accounts (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    cash_registers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        NAME VARCHAR(100) NOT NULL,
        gl_account_id BIGINT REFERENCES chart_of_accounts (id),
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 5. IMPUESTOS, CONDICIONES DE PAGO, MEDIOS DE PAGO, UNIDADES DE MEDIDA
-- =====================================================================
CREATE TABLE
    taxes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(100) NOT NULL,
        tax_scope VARCHAR(10) NOT NULL DEFAULT 'both' CHECK (tax_scope IN ('sales', 'purchase', 'both')),
        tax_kind VARCHAR(15) NOT NULL DEFAULT 'vat' CHECK (
            tax_kind IN (
                'vat',
                'sales_tax',
                'withholding',
                'excise',
                'other'
            )
        ),
        rate_type VARCHAR(10) NOT NULL DEFAULT 'percent' CHECK (rate_type IN ('percent', 'fixed')),
        rate NUMERIC(10, 4) NOT NULL DEFAULT 0,
        is_price_included BOOLEAN NOT NULL DEFAULT FALSE,
        account_id BIGINT REFERENCES chart_of_accounts (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    payment_terms (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    payment_term_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        payment_term_id BIGINT NOT NULL REFERENCES payment_terms (id) ON DELETE CASCADE,
        SEQUENCE INT NOT NULL DEFAULT 1,
        percentage NUMERIC(7, 4) NOT NULL DEFAULT 100,
        days INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    payment_methods (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(100) NOT NULL,
        method_type VARCHAR(10) NOT NULL CHECK (
            method_type IN (
                'cash',
                'bank',
                'card',
                'check',
                'transfer',
                'other'
            )
        ),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    units_of_measure (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code VARCHAR(20) NOT NULL UNIQUE,
        NAME VARCHAR(80) NOT NULL,
        category VARCHAR(30) NOT NULL DEFAULT 'unit', -- unit, weight, volume, length, time...
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    uom_conversions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        from_uom_id BIGINT NOT NULL REFERENCES units_of_measure (id),
        to_uom_id BIGINT NOT NULL REFERENCES units_of_measure (id),
        factor NUMERIC(18, 8) NOT NULL, -- 1 from_uom = factor to_uom
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (from_uom_id, to_uom_id)
    );

-- =====================================================================
-- 6. SOCIOS DE NEGOCIO (clientes, proveedores, otros)
-- =====================================================================
CREATE TABLE
    price_lists (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        list_type VARCHAR(10) NOT NULL DEFAULT 'sales' CHECK (list_type IN ('sales', 'purchase')),
        valid_from DATE,
        valid_to DATE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    partner_categories (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        parent_id BIGINT REFERENCES partner_categories (id),
        NAME VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    partners (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30),
        partner_type VARCHAR(10) NOT NULL DEFAULT 'company' CHECK (partner_type IN ('person', 'company')),
        legal_name VARCHAR(200) NOT NULL,
        trade_name VARCHAR(200),
        tax_id VARCHAR(50),
        category_id BIGINT REFERENCES partner_categories (id),
        is_customer BOOLEAN NOT NULL DEFAULT FALSE,
        is_supplier BOOLEAN NOT NULL DEFAULT FALSE,
        email VARCHAR(150),
        phone VARCHAR(50),
        mobile VARCHAR(50),
        website VARCHAR(200),
        currency_id BIGINT REFERENCES currencies (id),
        payment_term_id BIGINT REFERENCES payment_terms (id),
        price_list_id BIGINT REFERENCES price_lists (id),
        credit_limit NUMERIC(18, 4) NOT NULL DEFAULT 0,
        salesperson_id BIGINT REFERENCES users (id),
        receivable_account_id BIGINT REFERENCES chart_of_accounts (id),
        payable_account_id BIGINT REFERENCES chart_of_accounts (id),
        notes TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    partner_addresses (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        partner_id BIGINT NOT NULL REFERENCES partners (id) ON DELETE CASCADE,
        address_type VARCHAR(10) NOT NULL DEFAULT 'billing' CHECK (address_type IN ('billing', 'shipping', 'other')),
        address_line1 VARCHAR(255) NOT NULL,
        address_line2 VARCHAR(255),
        city_id BIGINT REFERENCES cities (id),
        country_id BIGINT REFERENCES countries (id),
        postal_code VARCHAR(20),
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    partner_contacts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        partner_id BIGINT NOT NULL REFERENCES partners (id) ON DELETE CASCADE,
        full_name VARCHAR(150) NOT NULL,
        job_title VARCHAR(100),
        email VARCHAR(150),
        phone VARCHAR(50),
        mobile VARCHAR(50),
        is_primary BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    partner_bank_accounts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        partner_id BIGINT NOT NULL REFERENCES partners (id) ON DELETE CASCADE,
        bank_id BIGINT REFERENCES banks (id),
        account_holder VARCHAR(150),
        account_number VARCHAR(60) NOT NULL,
        iban VARCHAR(40),
        currency_id BIGINT REFERENCES currencies (id),
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 7. PRODUCTOS
-- =====================================================================
CREATE TABLE
    product_categories (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        parent_id BIGINT REFERENCES product_categories (id),
        code VARCHAR(30),
        NAME VARCHAR(150) NOT NULL,
        income_account_id BIGINT REFERENCES chart_of_accounts (id),
        expense_account_id BIGINT REFERENCES chart_of_accounts (id),
        inventory_account_id BIGINT REFERENCES chart_of_accounts (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    brands (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, NAME)
    );

CREATE TABLE
    product_attributes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL, -- Color, Talla...
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    product_attribute_values (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        attribute_id BIGINT NOT NULL REFERENCES product_attributes (id) ON DELETE CASCADE,
        VALUE VARCHAR(100) NOT NULL, -- Rojo, XL...
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    products (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        sku VARCHAR(60) NOT NULL,
        NAME VARCHAR(250) NOT NULL,
        description TEXT,
        product_type VARCHAR(12) NOT NULL DEFAULT 'storable' CHECK (
            product_type IN ('storable', 'consumable', 'service', 'kit')
        ),
        category_id BIGINT REFERENCES product_categories (id),
        brand_id BIGINT REFERENCES brands (id),
        uom_id BIGINT NOT NULL REFERENCES units_of_measure (id),
        sale_uom_id BIGINT REFERENCES units_of_measure (id),
        purchase_uom_id BIGINT REFERENCES units_of_measure (id),
        tracking VARCHAR(10) NOT NULL DEFAULT 'none' CHECK (tracking IN ('none', 'lot', 'serial')),
        cost_method VARCHAR(10) NOT NULL DEFAULT 'average' CHECK (cost_method IN ('standard', 'average', 'fifo')),
        standard_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        list_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        sale_tax_id BIGINT REFERENCES taxes (id),
        purchase_tax_id BIGINT REFERENCES taxes (id),
        income_account_id BIGINT REFERENCES chart_of_accounts (id),
        expense_account_id BIGINT REFERENCES chart_of_accounts (id),
        inventory_account_id BIGINT REFERENCES chart_of_accounts (id),
        weight NUMERIC(14, 4),
        volume NUMERIC(14, 4),
        min_stock NUMERIC(18, 4) NOT NULL DEFAULT 0,
        max_stock NUMERIC(18, 4),
        reorder_point NUMERIC(18, 4),
        lead_time_days INT,
        is_sellable BOOLEAN NOT NULL DEFAULT TRUE,
        is_purchasable BOOLEAN NOT NULL DEFAULT TRUE,
        is_manufacturable BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, sku)
    );

CREATE TABLE
    product_variants (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        sku VARCHAR(60) NOT NULL UNIQUE,
        barcode VARCHAR(60),
        NAME VARCHAR(250),
        extra_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        COST NUMERIC(18, 4),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    variant_attribute_values (
        variant_id BIGINT NOT NULL REFERENCES product_variants (id) ON DELETE CASCADE,
        attribute_value_id BIGINT NOT NULL REFERENCES product_attribute_values (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (variant_id, attribute_value_id)
    );

CREATE TABLE
    product_barcodes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        variant_id BIGINT REFERENCES product_variants (id) ON DELETE CASCADE,
        barcode VARCHAR(60) NOT NULL UNIQUE,
        uom_id BIGINT REFERENCES units_of_measure (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    product_images (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        url TEXT NOT NULL,
        is_main BOOLEAN NOT NULL DEFAULT FALSE,
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    product_suppliers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        supplier_id BIGINT NOT NULL REFERENCES partners (id),
        supplier_sku VARCHAR(60),
        price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        currency_id BIGINT REFERENCES currencies (id),
        min_quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
        lead_time_days INT,
        is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    price_list_items (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        price_list_id BIGINT NOT NULL REFERENCES price_lists (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        min_quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
        price NUMERIC(18, 4) NOT NULL,
        discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        valid_from DATE,
        valid_to DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 8. RECURSOS HUMANOS
-- =====================================================================
CREATE TABLE
    departments (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        parent_id BIGINT REFERENCES departments (id),
        code VARCHAR(30),
        NAME VARCHAR(150) NOT NULL,
        manager_id BIGINT, -- FK diferida a employees
        cost_center_id BIGINT REFERENCES cost_centers (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    job_positions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        department_id BIGINT REFERENCES departments (id),
        NAME VARCHAR(150) NOT NULL,
        description TEXT,
        min_salary NUMERIC(18, 4),
        max_salary NUMERIC(18, 4),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    employees (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        user_id BIGINT REFERENCES users (id),
        employee_number VARCHAR(30) NOT NULL,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        national_id VARCHAR(50),
        tax_id VARCHAR(50),
        social_security_number VARCHAR(50),
        birth_date DATE,
        gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
        marital_status VARCHAR(15),
        email VARCHAR(150),
        phone VARCHAR(50),
        address TEXT,
        city_id BIGINT REFERENCES cities (id),
        department_id BIGINT REFERENCES departments (id),
        position_id BIGINT REFERENCES job_positions (id),
        manager_id BIGINT REFERENCES employees (id),
        hire_date DATE NOT NULL,
        termination_date DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (
            status IN ('active', 'on_leave', 'suspended', 'terminated')
        ),
        bank_id BIGINT REFERENCES banks (id),
        bank_account_number VARCHAR(60),
        emergency_contact_name VARCHAR(150),
        emergency_contact_phone VARCHAR(50),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, employee_number)
    );

CREATE TABLE
    employee_contracts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        employee_id BIGINT NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
        contract_type VARCHAR(15) NOT NULL CHECK (
            contract_type IN (
                'indefinite',
                'fixed_term',
                'part_time',
                'internship',
                'freelance'
            )
        ),
        start_date DATE NOT NULL,
        end_date DATE,
        salary NUMERIC(18, 4) NOT NULL,
        salary_period VARCHAR(10) NOT NULL DEFAULT 'monthly' CHECK (
            salary_period IN (
                'hourly',
                'daily',
                'weekly',
                'biweekly',
                'monthly',
                'yearly'
            )
        ),
        currency_id BIGINT REFERENCES currencies (id),
        weekly_hours NUMERIC(5, 2),
        status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (
            status IN ('draft', 'active', 'expired', 'terminated')
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    attendance_records (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        employee_id BIGINT NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
        work_date DATE NOT NULL,
        check_in TIMESTAMPTZ,
        check_out TIMESTAMPTZ,
        worked_hours NUMERIC(6, 2),
        source VARCHAR(15) NOT NULL DEFAULT 'manual' CHECK (
            source IN ('manual', 'biometric', 'web', 'mobile')
        ),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    leave_types (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        is_paid BOOLEAN NOT NULL DEFAULT TRUE,
        default_days_year NUMERIC(5, 2),
        requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    leave_requests (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        employee_id BIGINT NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
        leave_type_id BIGINT NOT NULL REFERENCES leave_types (id),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        days NUMERIC(6, 2) NOT NULL,
        reason TEXT,
        status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (
            status IN ('pending', 'approved', 'rejected', 'cancelled')
        ),
        approved_by BIGINT REFERENCES users (id),
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (end_date >= start_date)
    );

-- =====================================================================
-- 9. INVENTARIO Y ALMACENES
-- =====================================================================
CREATE TABLE
    warehouses (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        address TEXT,
        city_id BIGINT REFERENCES cities (id),
        manager_id BIGINT REFERENCES employees (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    warehouse_locations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id) ON DELETE CASCADE,
        parent_id BIGINT REFERENCES warehouse_locations (id),
        code VARCHAR(40) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        location_type VARCHAR(12) NOT NULL DEFAULT 'internal' CHECK (
            location_type IN (
                'internal',
                'receiving',
                'shipping',
                'transit',
                'scrap',
                'production',
                'virtual'
            )
        ),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (warehouse_id, code)
    );

CREATE TABLE
    lots (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_number VARCHAR(80) NOT NULL,
        manufacture_date DATE,
        expiry_date DATE,
        supplier_id BIGINT REFERENCES partners (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (product_id, lot_number)
    );

CREATE TABLE
    serial_numbers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        serial_number VARCHAR(100) NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'in_stock' CHECK (
            status IN (
                'in_stock',
                'sold',
                'returned',
                'scrapped',
                'reserved'
            )
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (product_id, serial_number)
    );

CREATE TABLE
    stock_levels (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        location_id BIGINT REFERENCES warehouse_locations (id),
        lot_id BIGINT REFERENCES lots (id),
        quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        reserved_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE UNIQUE INDEX uq_stock_levels ON stock_levels (
    product_id,
    COALESCE(variant_id, 0),
    warehouse_id,
    COALESCE(location_id, 0),
    COALESCE(lot_id, 0)
);

-- Libro de movimientos de inventario (kardex)
CREATE TABLE
    stock_movements (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        serial_id BIGINT REFERENCES serial_numbers (id),
        from_location_id BIGINT REFERENCES warehouse_locations (id),
        to_location_id BIGINT REFERENCES warehouse_locations (id),
        from_warehouse_id BIGINT REFERENCES warehouses (id),
        to_warehouse_id BIGINT REFERENCES warehouses (id),
        movement_type VARCHAR(20) NOT NULL CHECK (
            movement_type IN (
                'purchase_receipt',
                'sale_delivery',
                'sale_return',
                'purchase_return',
                'transfer',
                'adjustment_in',
                'adjustment_out',
                'production_consume',
                'production_output',
                'scrap',
                'initial'
            )
        ),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        movement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reference_type VARCHAR(50),
        reference_id BIGINT,
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- Capas de valoración (FIFO / costo promedio)
CREATE TABLE
    stock_valuation_layers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        stock_movement_id BIGINT REFERENCES stock_movements (id),
        quantity NUMERIC(18, 4) NOT NULL,
        remaining_quantity NUMERIC(18, 4) NOT NULL,
        unit_cost NUMERIC(18, 4) NOT NULL,
        total_value NUMERIC(18, 4) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    stock_transfers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        transfer_number VARCHAR(40) NOT NULL,
        from_warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        to_warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        transfer_date DATE NOT NULL DEFAULT CURRENT_DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'confirmed',
                'in_transit',
                'received',
                'cancelled'
            )
        ),
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, transfer_number)
    );

CREATE TABLE
    stock_transfer_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        transfer_id BIGINT NOT NULL REFERENCES stock_transfers (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        quantity NUMERIC(18, 4) NOT NULL,
        received_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        uom_id BIGINT REFERENCES units_of_measure (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    inventory_adjustments (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        adjustment_number VARCHAR(40) NOT NULL,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        adjustment_type VARCHAR(12) NOT NULL DEFAULT 'count' CHECK (
            adjustment_type IN (
                'count',
                'damage',
                'loss',
                'found',
                'expiry',
                'other'
            )
        ),
        adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN ('draft', 'in_progress', 'validated', 'cancelled')
        ),
        reason TEXT,
        journal_entry_id BIGINT, -- FK diferida
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, adjustment_number)
    );

CREATE TABLE
    inventory_adjustment_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        adjustment_id BIGINT NOT NULL REFERENCES inventory_adjustments (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        location_id BIGINT REFERENCES warehouse_locations (id),
        lot_id BIGINT REFERENCES lots (id),
        system_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        counted_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        difference NUMERIC(18, 4) NOT NULL DEFAULT 0,
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 10. CRM
-- =====================================================================
CREATE TABLE
    crm_stages (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        SEQUENCE INT NOT NULL DEFAULT 1,
        probability NUMERIC(5, 2) NOT NULL DEFAULT 0,
        is_won BOOLEAN NOT NULL DEFAULT FALSE,
        is_lost BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    crm_lead_sources (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    crm_campaigns (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(150) NOT NULL,
        start_date DATE,
        end_date DATE,
        budget NUMERIC(18, 4),
        status VARCHAR(10) NOT NULL DEFAULT 'planned' CHECK (
            status IN ('planned', 'active', 'finished', 'cancelled')
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    crm_leads (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(200) NOT NULL,
        contact_name VARCHAR(150),
        email VARCHAR(150),
        phone VARCHAR(50),
        source_id BIGINT REFERENCES crm_lead_sources (id),
        campaign_id BIGINT REFERENCES crm_campaigns (id),
        owner_id BIGINT REFERENCES users (id),
        status VARCHAR(12) NOT NULL DEFAULT 'new' CHECK (
            status IN (
                'new',
                'contacted',
                'qualified',
                'converted',
                'discarded'
            )
        ),
        partner_id BIGINT REFERENCES partners (id),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    crm_opportunities (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        lead_id BIGINT REFERENCES crm_leads (id),
        partner_id BIGINT REFERENCES partners (id),
        NAME VARCHAR(200) NOT NULL,
        stage_id BIGINT NOT NULL REFERENCES crm_stages (id),
        owner_id BIGINT REFERENCES users (id),
        expected_revenue NUMERIC(18, 4) NOT NULL DEFAULT 0,
        currency_id BIGINT REFERENCES currencies (id),
        probability NUMERIC(5, 2) NOT NULL DEFAULT 0,
        expected_close_date DATE,
        status VARCHAR(8) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost')),
        lost_reason TEXT,
        closed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    crm_activities (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        activity_type VARCHAR(10) NOT NULL CHECK (
            activity_type IN (
                'call',
                'email',
                'meeting',
                'task',
                'visit',
                'other'
            )
        ),
        subject VARCHAR(200) NOT NULL,
        description TEXT,
        due_date TIMESTAMPTZ,
        status VARCHAR(10) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'done', 'cancelled')),
        assigned_to BIGINT REFERENCES users (id),
        partner_id BIGINT REFERENCES partners (id),
        lead_id BIGINT REFERENCES crm_leads (id),
        opportunity_id BIGINT REFERENCES crm_opportunities (id),
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 11. CONTABILIDAD: ASIENTOS, PRESUPUESTOS, ACTIVOS FIJOS
-- =====================================================================
CREATE TABLE
    journal_entries (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        journal_id BIGINT NOT NULL REFERENCES journals (id),
        period_id BIGINT REFERENCES fiscal_periods (id),
        entry_number VARCHAR(40) NOT NULL,
        entry_date DATE NOT NULL,
        reference VARCHAR(100),
        description TEXT,
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'cancelled')),
        source_type VARCHAR(50), -- 'invoice','payment','payroll',...
        source_id BIGINT,
        currency_id BIGINT REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        total_debit NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total_credit NUMERIC(18, 4) NOT NULL DEFAULT 0,
        posted_by BIGINT REFERENCES users (id),
        posted_at TIMESTAMPTZ,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, entry_number)
    );

CREATE TABLE
    journal_entry_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        entry_id BIGINT NOT NULL REFERENCES journal_entries (id) ON DELETE CASCADE,
        account_id BIGINT NOT NULL REFERENCES chart_of_accounts (id),
        partner_id BIGINT REFERENCES partners (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        description TEXT,
        debit NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (debit >= 0),
        credit NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (credit >= 0),
        currency_id BIGINT REFERENCES currencies (id),
        amount_currency NUMERIC(18, 4),
        due_date DATE,
        is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (
            NOT (
                debit > 0
                AND credit > 0
            )
        )
    );

CREATE TABLE
    budgets (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        fiscal_year_id BIGINT NOT NULL REFERENCES fiscal_years (id),
        NAME VARCHAR(150) NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'closed')),
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    budget_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        budget_id BIGINT NOT NULL REFERENCES budgets (id) ON DELETE CASCADE,
        account_id BIGINT NOT NULL REFERENCES chart_of_accounts (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        period_id BIGINT REFERENCES fiscal_periods (id),
        planned_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    asset_categories (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        depreciation_method VARCHAR(15) NOT NULL DEFAULT 'straight_line' CHECK (
            depreciation_method IN ('straight_line', 'declining_balance', 'units')
        ),
        useful_life_months INT NOT NULL,
        asset_account_id BIGINT REFERENCES chart_of_accounts (id),
        depreciation_account_id BIGINT REFERENCES chart_of_accounts (id),
        accumulated_depr_account_id BIGINT REFERENCES chart_of_accounts (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    fixed_assets (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        category_id BIGINT NOT NULL REFERENCES asset_categories (id),
        code VARCHAR(40) NOT NULL,
        NAME VARCHAR(200) NOT NULL,
        serial_number VARCHAR(100),
        purchase_date DATE NOT NULL,
        purchase_cost NUMERIC(18, 4) NOT NULL,
        salvage_value NUMERIC(18, 4) NOT NULL DEFAULT 0,
        useful_life_months INT NOT NULL,
        accumulated_depreciation NUMERIC(18, 4) NOT NULL DEFAULT 0,
        supplier_id BIGINT REFERENCES partners (id),
        branch_id BIGINT REFERENCES branches (id),
        responsible_id BIGINT REFERENCES employees (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (
            status IN (
                'draft',
                'active',
                'disposed',
                'fully_depreciated'
            )
        ),
        disposal_date DATE,
        disposal_value NUMERIC(18, 4),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    asset_depreciations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id BIGINT NOT NULL REFERENCES fixed_assets (id) ON DELETE CASCADE,
        period_id BIGINT REFERENCES fiscal_periods (id),
        depreciation_date DATE NOT NULL,
        amount NUMERIC(18, 4) NOT NULL,
        journal_entry_id BIGINT REFERENCES journal_entries (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 12. COMPRAS
-- =====================================================================
CREATE TABLE
    purchase_requisitions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        requisition_number VARCHAR(40) NOT NULL,
        requested_by BIGINT REFERENCES users (id),
        department_id BIGINT REFERENCES departments (id),
        request_date DATE NOT NULL DEFAULT CURRENT_DATE,
        required_date DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'submitted',
                'approved',
                'rejected',
                'ordered',
                'cancelled'
            )
        ),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, requisition_number)
    );

CREATE TABLE
    purchase_requisition_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        requisition_id BIGINT NOT NULL REFERENCES purchase_requisitions (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        description TEXT,
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        estimated_price NUMERIC(18, 4),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    purchase_orders (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        order_number VARCHAR(40) NOT NULL,
        supplier_id BIGINT NOT NULL REFERENCES partners (id),
        requisition_id BIGINT REFERENCES purchase_requisitions (id),
        order_date DATE NOT NULL DEFAULT CURRENT_DATE,
        expected_date DATE,
        warehouse_id BIGINT REFERENCES warehouses (id),
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        payment_term_id BIGINT REFERENCES payment_terms (id),
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'sent',
                'confirmed',
                'partial',
                'received',
                'invoiced',
                'closed',
                'cancelled'
            )
        ),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        approved_by BIGINT REFERENCES users (id),
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, order_number)
    );

CREATE TABLE
    purchase_order_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders (id) ON DELETE CASCADE,
        line_number INT NOT NULL DEFAULT 1,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        description TEXT,
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        tax_id BIGINT REFERENCES taxes (id),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        received_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        invoiced_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    goods_receipts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        receipt_number VARCHAR(40) NOT NULL,
        purchase_order_id BIGINT REFERENCES purchase_orders (id),
        supplier_id BIGINT NOT NULL REFERENCES partners (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
        supplier_document VARCHAR(60),
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'received', 'cancelled')),
        notes TEXT,
        received_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, receipt_number)
    );

CREATE TABLE
    goods_receipt_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        goods_receipt_id BIGINT NOT NULL REFERENCES goods_receipts (id) ON DELETE CASCADE,
        purchase_order_line_id BIGINT REFERENCES purchase_order_lines (id),
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        location_id BIGINT REFERENCES warehouse_locations (id),
        lot_id BIGINT REFERENCES lots (id),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    purchase_returns (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        return_number VARCHAR(40) NOT NULL,
        supplier_id BIGINT NOT NULL REFERENCES partners (id),
        goods_receipt_id BIGINT REFERENCES goods_receipts (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        return_date DATE NOT NULL DEFAULT CURRENT_DATE,
        reason TEXT,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'cancelled')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, return_number)
    );

CREATE TABLE
    purchase_return_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        purchase_return_id BIGINT NOT NULL REFERENCES purchase_returns (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 13. VENTAS Y POS
-- =====================================================================
CREATE TABLE
    sales_quotations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        quotation_number VARCHAR(40) NOT NULL,
        customer_id BIGINT NOT NULL REFERENCES partners (id),
        opportunity_id BIGINT REFERENCES crm_opportunities (id),
        salesperson_id BIGINT REFERENCES users (id),
        quotation_date DATE NOT NULL DEFAULT CURRENT_DATE,
        valid_until DATE,
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        price_list_id BIGINT REFERENCES price_lists (id),
        payment_term_id BIGINT REFERENCES payment_terms (id),
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'sent',
                'accepted',
                'rejected',
                'expired',
                'converted'
            )
        ),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        terms TEXT,
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, quotation_number)
    );

CREATE TABLE
    sales_quotation_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        quotation_id BIGINT NOT NULL REFERENCES sales_quotations (id) ON DELETE CASCADE,
        line_number INT NOT NULL DEFAULT 1,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        description TEXT,
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        tax_id BIGINT REFERENCES taxes (id),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    sales_orders (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        order_number VARCHAR(40) NOT NULL,
        customer_id BIGINT NOT NULL REFERENCES partners (id),
        quotation_id BIGINT REFERENCES sales_quotations (id),
        salesperson_id BIGINT REFERENCES users (id),
        order_date DATE NOT NULL DEFAULT CURRENT_DATE,
        delivery_date DATE,
        channel VARCHAR(10) NOT NULL DEFAULT 'direct' CHECK (
            channel IN ('direct', 'pos', 'web', 'phone', 'other')
        ),
        warehouse_id BIGINT REFERENCES warehouses (id),
        billing_address_id BIGINT REFERENCES partner_addresses (id),
        shipping_address_id BIGINT REFERENCES partner_addresses (id),
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        price_list_id BIGINT REFERENCES price_lists (id),
        payment_term_id BIGINT REFERENCES payment_terms (id),
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'confirmed',
                'partial',
                'delivered',
                'invoiced',
                'closed',
                'cancelled'
            )
        ),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, order_number)
    );

CREATE TABLE
    sales_order_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        sales_order_id BIGINT NOT NULL REFERENCES sales_orders (id) ON DELETE CASCADE,
        line_number INT NOT NULL DEFAULT 1,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        description TEXT,
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        tax_id BIGINT REFERENCES taxes (id),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        delivered_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        invoiced_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    delivery_notes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        delivery_number VARCHAR(40) NOT NULL,
        sales_order_id BIGINT REFERENCES sales_orders (id),
        customer_id BIGINT NOT NULL REFERENCES partners (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        shipping_address_id BIGINT REFERENCES partner_addresses (id),
        delivery_date DATE NOT NULL DEFAULT CURRENT_DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'ready',
                'shipped',
                'delivered',
                'cancelled'
            )
        ),
        notes TEXT,
        delivered_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, delivery_number)
    );

CREATE TABLE
    delivery_note_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        delivery_note_id BIGINT NOT NULL REFERENCES delivery_notes (id) ON DELETE CASCADE,
        sales_order_line_id BIGINT REFERENCES sales_order_lines (id),
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        location_id BIGINT REFERENCES warehouse_locations (id),
        lot_id BIGINT REFERENCES lots (id),
        serial_id BIGINT REFERENCES serial_numbers (id),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    sales_returns (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        return_number VARCHAR(40) NOT NULL,
        customer_id BIGINT NOT NULL REFERENCES partners (id),
        delivery_note_id BIGINT REFERENCES delivery_notes (id),
        sales_order_id BIGINT REFERENCES sales_orders (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        return_date DATE NOT NULL DEFAULT CURRENT_DATE,
        reason TEXT,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN ('draft', 'confirmed', 'received', 'cancelled')
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, return_number)
    );

CREATE TABLE
    sales_return_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        sales_return_id BIGINT NOT NULL REFERENCES sales_returns (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    pos_sessions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        cash_register_id BIGINT NOT NULL REFERENCES cash_registers (id),
        opened_by BIGINT NOT NULL REFERENCES users (id),
        closed_by BIGINT REFERENCES users (id),
        opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ,
        opening_balance NUMERIC(18, 4) NOT NULL DEFAULT 0,
        closing_balance NUMERIC(18, 4),
        expected_balance NUMERIC(18, 4),
        status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 14. LOGÍSTICA
-- =====================================================================
CREATE TABLE
    carriers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(150) NOT NULL,
        tax_id VARCHAR(50),
        phone VARCHAR(50),
        email VARCHAR(150),
        tracking_url TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    shipments (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        delivery_note_id BIGINT REFERENCES delivery_notes (id),
        carrier_id BIGINT REFERENCES carriers (id),
        tracking_number VARCHAR(100),
        vehicle_plate VARCHAR(30),
        driver_name VARCHAR(150),
        shipped_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ,
        shipping_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (
            status IN (
                'pending',
                'in_transit',
                'delivered',
                'returned',
                'cancelled'
            )
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 15. FACTURACIÓN Y PAGOS
-- =====================================================================
CREATE TABLE
    invoices (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        branch_id BIGINT REFERENCES branches (id),
        invoice_type VARCHAR(20) NOT NULL CHECK (
            invoice_type IN (
                'customer_invoice',
                'customer_credit_note',
                'supplier_invoice',
                'supplier_credit_note'
            )
        ),
        invoice_number VARCHAR(60) NOT NULL,
        supplier_reference VARCHAR(80), -- nº de factura del proveedor
        partner_id BIGINT NOT NULL REFERENCES partners (id),
        sales_order_id BIGINT REFERENCES sales_orders (id),
        purchase_order_id BIGINT REFERENCES purchase_orders (id),
        origin_invoice_id BIGINT REFERENCES invoices (id), -- factura original (notas de crédito)
        pos_session_id BIGINT REFERENCES pos_sessions (id),
        invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
        due_date DATE,
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        payment_term_id BIGINT REFERENCES payment_terms (id),
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN ('draft', 'posted', 'paid', 'partial', 'cancelled')
        ),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        amount_paid NUMERIC(18, 4) NOT NULL DEFAULT 0,
        amount_due NUMERIC(18, 4) NOT NULL DEFAULT 0,
        fiscal_authorization_code VARCHAR(100), -- CAE/CUFE/UUID de facturación electrónica
        journal_entry_id BIGINT REFERENCES journal_entries (id),
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, invoice_type, invoice_number)
    );

CREATE TABLE
    invoice_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        invoice_id BIGINT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
        line_number INT NOT NULL DEFAULT 1,
        product_id BIGINT REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        account_id BIGINT REFERENCES chart_of_accounts (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        sales_order_line_id BIGINT REFERENCES sales_order_lines (id),
        purchase_order_line_id BIGINT REFERENCES purchase_order_lines (id),
        description TEXT,
        quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0,
        discount_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        tax_id BIGINT REFERENCES taxes (id),
        subtotal NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        total NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    invoice_taxes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        invoice_id BIGINT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
        tax_id BIGINT NOT NULL REFERENCES taxes (id),
        base_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    payments (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        payment_number VARCHAR(40) NOT NULL,
        payment_type VARCHAR(10) NOT NULL CHECK (payment_type IN ('inbound', 'outbound')), -- cobro / pago
        partner_id BIGINT REFERENCES partners (id),
        payment_method_id BIGINT NOT NULL REFERENCES payment_methods (id),
        bank_account_id BIGINT REFERENCES bank_accounts (id),
        cash_register_id BIGINT REFERENCES cash_registers (id),
        pos_session_id BIGINT REFERENCES pos_sessions (id),
        payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        amount NUMERIC(18, 4) NOT NULL CHECK (amount > 0),
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1,
        reference VARCHAR(100),
        check_number VARCHAR(40),
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (
            status IN ('draft', 'posted', 'reconciled', 'cancelled')
        ),
        journal_entry_id BIGINT REFERENCES journal_entries (id),
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, payment_number)
    );

CREATE TABLE
    payment_allocations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        payment_id BIGINT NOT NULL REFERENCES payments (id) ON DELETE CASCADE,
        invoice_id BIGINT NOT NULL REFERENCES invoices (id),
        amount NUMERIC(18, 4) NOT NULL CHECK (amount > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 16. CONCILIACIÓN BANCARIA
-- =====================================================================
CREATE TABLE
    bank_statements (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        bank_account_id BIGINT NOT NULL REFERENCES bank_accounts (id),
        statement_date DATE NOT NULL,
        opening_balance NUMERIC(18, 4) NOT NULL DEFAULT 0,
        closing_balance NUMERIC(18, 4) NOT NULL DEFAULT 0,
        status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reconciled', 'closed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    bank_statement_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        statement_id BIGINT NOT NULL REFERENCES bank_statements (id) ON DELETE CASCADE,
        transaction_date DATE NOT NULL,
        description TEXT,
        reference VARCHAR(100),
        amount NUMERIC(18, 4) NOT NULL, -- positivo = ingreso, negativo = egreso
        partner_id BIGINT REFERENCES partners (id),
        payment_id BIGINT REFERENCES payments (id),
        journal_entry_line_id BIGINT REFERENCES journal_entry_lines (id),
        is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 17. MANUFACTURA
-- =====================================================================
CREATE TABLE
    work_centers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        warehouse_id BIGINT REFERENCES warehouses (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        capacity_per_hour NUMERIC(14, 4),
        cost_per_hour NUMERIC(18, 4) NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    boms (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        code VARCHAR(40),
        VERSION VARCHAR(20) NOT NULL DEFAULT '1',
        bom_type VARCHAR(12) NOT NULL DEFAULT 'manufacture' CHECK (bom_type IN ('manufacture', 'kit')),
        quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
        uom_id BIGINT REFERENCES units_of_measure (id),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    bom_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        bom_id BIGINT NOT NULL REFERENCES boms (id) ON DELETE CASCADE,
        component_product_id BIGINT NOT NULL REFERENCES products (id),
        component_variant_id BIGINT REFERENCES product_variants (id),
        quantity NUMERIC(18, 4) NOT NULL,
        uom_id BIGINT REFERENCES units_of_measure (id),
        scrap_pct NUMERIC(7, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    bom_operations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        bom_id BIGINT NOT NULL REFERENCES boms (id) ON DELETE CASCADE,
        work_center_id BIGINT NOT NULL REFERENCES work_centers (id),
        SEQUENCE INT NOT NULL DEFAULT 1,
        NAME VARCHAR(150) NOT NULL,
        setup_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
        duration_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    production_orders (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        order_number VARCHAR(40) NOT NULL,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        bom_id BIGINT REFERENCES boms (id),
        sales_order_id BIGINT REFERENCES sales_orders (id),
        planned_quantity NUMERIC(18, 4) NOT NULL,
        produced_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        uom_id BIGINT REFERENCES units_of_measure (id),
        source_location_id BIGINT REFERENCES warehouse_locations (id),
        destination_location_id BIGINT REFERENCES warehouse_locations (id),
        planned_start TIMESTAMPTZ,
        planned_end TIMESTAMPTZ,
        actual_start TIMESTAMPTZ,
        actual_end TIMESTAMPTZ,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'confirmed',
                'in_progress',
                'done',
                'cancelled'
            )
        ),
        total_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        notes TEXT,
        created_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, order_number)
    );

CREATE TABLE
    production_order_materials (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        production_order_id BIGINT NOT NULL REFERENCES production_orders (id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products (id),
        variant_id BIGINT REFERENCES product_variants (id),
        lot_id BIGINT REFERENCES lots (id),
        planned_quantity NUMERIC(18, 4) NOT NULL,
        consumed_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
        uom_id BIGINT REFERENCES units_of_measure (id),
        unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    production_order_operations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        production_order_id BIGINT NOT NULL REFERENCES production_orders (id) ON DELETE CASCADE,
        work_center_id BIGINT NOT NULL REFERENCES work_centers (id),
        SEQUENCE INT NOT NULL DEFAULT 1,
        NAME VARCHAR(150) NOT NULL,
        planned_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
        actual_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
        status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (
            status IN ('pending', 'in_progress', 'done', 'cancelled')
        ),
        started_at TIMESTAMPTZ,
        finished_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 18. PROYECTOS Y PARTES DE HORAS
-- =====================================================================
CREATE TABLE
    projects (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(200) NOT NULL,
        description TEXT,
        customer_id BIGINT REFERENCES partners (id),
        manager_id BIGINT REFERENCES employees (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        start_date DATE,
        end_date DATE,
        budget_amount NUMERIC(18, 4),
        currency_id BIGINT REFERENCES currencies (id),
        status VARCHAR(12) NOT NULL DEFAULT 'planned' CHECK (
            status IN (
                'planned',
                'active',
                'on_hold',
                'completed',
                'cancelled'
            )
        ),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    project_tasks (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        project_id BIGINT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
        parent_id BIGINT REFERENCES project_tasks (id),
        NAME VARCHAR(200) NOT NULL,
        description TEXT,
        assigned_to BIGINT REFERENCES employees (id),
        priority VARCHAR(8) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
        status VARCHAR(12) NOT NULL DEFAULT 'todo' CHECK (
            status IN (
                'todo',
                'in_progress',
                'review',
                'done',
                'cancelled'
            )
        ),
        planned_hours NUMERIC(10, 2),
        start_date DATE,
        due_date DATE,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    timesheets (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        employee_id BIGINT NOT NULL REFERENCES employees (id),
        project_id BIGINT NOT NULL REFERENCES projects (id),
        task_id BIGINT REFERENCES project_tasks (id),
        work_date DATE NOT NULL,
        hours NUMERIC(6, 2) NOT NULL CHECK (hours > 0),
        description TEXT,
        is_billable BOOLEAN NOT NULL DEFAULT TRUE,
        invoice_id BIGINT REFERENCES invoices (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 19. NÓMINA Y GASTOS
-- =====================================================================
CREATE TABLE
    payroll_concepts (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        code VARCHAR(30) NOT NULL,
        NAME VARCHAR(150) NOT NULL,
        concept_type VARCHAR(20) NOT NULL CHECK (
            concept_type IN ('earning', 'deduction', 'employer_contribution')
        ),
        calculation_type VARCHAR(10) NOT NULL DEFAULT 'fixed' CHECK (
            calculation_type IN ('fixed', 'percent', 'formula')
        ),
        default_value NUMERIC(18, 4) NOT NULL DEFAULT 0,
        formula TEXT,
        account_id BIGINT REFERENCES chart_of_accounts (id),
        is_taxable BOOLEAN NOT NULL DEFAULT TRUE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, code)
    );

CREATE TABLE
    payroll_periods (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(100) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        payment_date DATE,
        status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (
            status IN (
                'open',
                'calculated',
                'approved',
                'paid',
                'closed'
            )
        ),
        journal_entry_id BIGINT REFERENCES journal_entries (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    payslips (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        payroll_period_id BIGINT NOT NULL REFERENCES payroll_periods (id) ON DELETE CASCADE,
        employee_id BIGINT NOT NULL REFERENCES employees (id),
        contract_id BIGINT REFERENCES employee_contracts (id),
        worked_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
        gross_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        deductions_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        net_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        employer_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (
            status IN ('draft', 'confirmed', 'paid', 'cancelled')
        ),
        payment_id BIGINT REFERENCES payments (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (payroll_period_id, employee_id)
    );

CREATE TABLE
    payslip_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        payslip_id BIGINT NOT NULL REFERENCES payslips (id) ON DELETE CASCADE,
        concept_id BIGINT NOT NULL REFERENCES payroll_concepts (id),
        quantity NUMERIC(14, 4) NOT NULL DEFAULT 1,
        rate NUMERIC(18, 4) NOT NULL DEFAULT 0,
        amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    expense_reports (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        employee_id BIGINT NOT NULL REFERENCES employees (id),
        report_number VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        report_date DATE NOT NULL DEFAULT CURRENT_DATE,
        currency_id BIGINT NOT NULL REFERENCES currencies (id),
        total_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (
            status IN (
                'draft',
                'submitted',
                'approved',
                'rejected',
                'paid'
            )
        ),
        approved_by BIGINT REFERENCES users (id),
        payment_id BIGINT REFERENCES payments (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, report_number)
    );

CREATE TABLE
    expense_report_lines (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        expense_report_id BIGINT NOT NULL REFERENCES expense_reports (id) ON DELETE CASCADE,
        expense_date DATE NOT NULL,
        category VARCHAR(80),
        description TEXT,
        account_id BIGINT REFERENCES chart_of_accounts (id),
        cost_center_id BIGINT REFERENCES cost_centers (id),
        project_id BIGINT REFERENCES projects (id),
        amount NUMERIC(18, 4) NOT NULL,
        tax_id BIGINT REFERENCES taxes (id),
        receipt_url TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 20. TRANSVERSALES
-- =====================================================================
CREATE TABLE
    attachments (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id),
        table_name VARCHAR(100) NOT NULL, -- tabla del registro al que se adjunta
        record_id BIGINT NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100),
        file_size BIGINT,
        storage_path TEXT NOT NULL,
        uploaded_by BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    notes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id),
        table_name VARCHAR(100) NOT NULL,
        record_id BIGINT NOT NULL,
        body TEXT NOT NULL,
        is_internal BOOLEAN NOT NULL DEFAULT TRUE,
        author_id BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    tags (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        NAME VARCHAR(80) NOT NULL,
        color VARCHAR(10),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (company_id, NAME)
    );

CREATE TABLE
    taggables (
        tag_id BIGINT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
        table_name VARCHAR(100) NOT NULL,
        record_id BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (tag_id, table_name, record_id)
    );

CREATE TABLE
    approval_workflows (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        document_type VARCHAR(50) NOT NULL, -- 'purchase_order','expense_report',...
        NAME VARCHAR(150) NOT NULL,
        min_amount NUMERIC(18, 4),
        max_amount NUMERIC(18, 4),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    approval_workflow_steps (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        workflow_id BIGINT NOT NULL REFERENCES approval_workflows (id) ON DELETE CASCADE,
        step_order INT NOT NULL,
        approver_role_id BIGINT REFERENCES roles (id),
        approver_user_id BIGINT REFERENCES users (id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    approval_requests (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES companies (id),
        workflow_id BIGINT REFERENCES approval_workflows (id),
        step_id BIGINT REFERENCES approval_workflow_steps (id),
        table_name VARCHAR(100) NOT NULL,
        record_id BIGINT NOT NULL,
        requested_by BIGINT NOT NULL REFERENCES users (id),
        approver_id BIGINT REFERENCES users (id),
        status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (
            status IN ('pending', 'approved', 'rejected', 'cancelled')
        ),
        COMMENTS TEXT,
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    notifications (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        message TEXT,
        link_table VARCHAR(100),
        link_id BIGINT,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        read_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE TABLE
    email_templates (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT REFERENCES companies (id),
        code VARCHAR(60) NOT NULL,
        subject VARCHAR(250) NOT NULL,
        body_html TEXT NOT NULL,
        LANGUAGE VARCHAR(10) NOT NULL DEFAULT 'es',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- =====================================================================
-- 21. CLAVES FORÁNEAS DIFERIDAS (referencias circulares)
-- =====================================================================
ALTER TABLE users
ADD CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees (id);

ALTER TABLE departments
ADD CONSTRAINT fk_departments_manager FOREIGN KEY (manager_id) REFERENCES employees (id);

ALTER TABLE inventory_adjustments
ADD CONSTRAINT fk_inv_adj_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id);

-- =====================================================================
-- TRIGGERS updated_at (en toda tabla que tenga la columna)
-- =====================================================================
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT c.table_name
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = current_schema()
          AND c.column_name = 'updated_at'
          AND t.table_type = 'BASE TABLE'
    LOOP
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I
             FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
            r.table_name, r.table_name);
    END LOOP;
END $$;

-- =====================================================================
-- ÍNDICES AUTOMÁTICOS SOBRE TODAS LAS CLAVES FORÁNEAS DE UNA COLUMNA
-- (PostgreSQL no los crea por defecto)
-- =====================================================================
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT cl.relname AS tbl, a.attname AS col
        FROM pg_constraint c
        JOIN pg_class cl     ON cl.oid = c.conrelid
        JOIN pg_attribute a  ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.contype = 'f'
          AND array_length(c.conkey, 1) = 1
          AND c.connamespace = current_schema()::regnamespace
    LOOP
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS %I ON %I (%I)',
            'ix_' || left(r.tbl, 28) || '_' || left(r.col, 22) || '_' || left(md5(r.tbl || '.' || r.col), 6),
            r.tbl, r.col);
    END LOOP;
END $$;

-- Índices adicionales de consulta frecuente
CREATE INDEX ix_stock_movements_date ON stock_movements (movement_date);

CREATE INDEX ix_stock_movements_reference ON stock_movements (reference_type, reference_id);

CREATE INDEX ix_journal_entries_date ON journal_entries (entry_date);

CREATE INDEX ix_invoices_date_status ON invoices (invoice_date, status);

CREATE INDEX ix_invoices_due_date ON invoices (due_date)
WHERE
    status IN ('posted', 'partial');

CREATE INDEX ix_audit_logs_table_record ON audit_logs (table_name, record_id);

CREATE INDEX ix_attachments_record ON attachments (table_name, record_id);

CREATE INDEX ix_notes_record ON notes (table_name, record_id);

CREATE INDEX ix_partners_tax_id ON partners (tax_id);

CREATE INDEX ix_products_name ON products (NAME);

CREATE INDEX ix_product_variants_barcode ON product_variants (barcode);

COMMIT;