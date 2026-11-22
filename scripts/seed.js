import { Pool } from "pg";
import { faker } from "@faker-js/faker";

const pool = new Pool({
  host: "localhost",
  port: 5433,
  user: "erp",
  password: "erp123",
  database: "erp_db",
});

const Q = async (sql, params = []) => {
  try {
    return await pool.query(sql, params);
  } catch (e) {
    if (e.code === "23505") return { rows: [] };
    throw e;
  }
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const bool = () => Math.random() < 0.5;
const rInt = (min, max) => faker.number.int({ min, max });
const rDec = (min, max) => Number(faker.number.int({ min, max }).toFixed(2));

async function getIds(sql) {
  const { rows } = await Q(sql);
  return rows.map((r) => r.id);
}

async function main() {
  // ================================================================
  // LIMPIEZA TOTAL DE LA BASE DE DATOS
  // ================================================================
  const { rows } = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname='public'`,
  );
  const tables = rows.map((r) => r.tablename).join(", ");
  if (tables)
    await pool.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
  console.log("Base de datos vaciada. Iniciando llenado...");

  // ================================================================
  // 1. MONEDAS
  // ================================================================
  const currencySymbols = {
    USD: "$",
    EUR: "€",
    MXN: "$",
    COP: "$",
    ARS: "$",
    BRL: "R$",
  };
  const currencies = [];
  for (const c of ["USD", "EUR", "MXN", "COP", "ARS", "BRL"]) {
    const r = await Q(
      `INSERT INTO currencies (code, NAME, symbol, decimals, is_active)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [c, "Moneda " + c, currencySymbols[c], 2, true],
    );
    currencies.push(r.rows[0].id);
  }

  // ================================================================
  // 2. PAÍSES, ESTADOS, CIUDADES
  // ================================================================
  const countries = [];
  const isoList = ["USA", "ESP", "MEX", "COL", "ARG", "BRA", "CHL", "PER"];
  for (let i = 0; i < 8; i++) {
    const r = await Q(
      `INSERT INTO countries (iso_code, NAME, phone_code, created_at)
       VALUES ($1,$2,$3,NOW()) RETURNING id`,
      [isoList[i], faker.location.country(), faker.string.numeric(3)],
    );
    countries.push(r.rows[0].id);
  }

  const baseCurrency = pick(currencies);

  // ================================================================
  // 3. EMPRESAS
  // ================================================================
  const companies = [];
  for (let i = 0; i < 3; i++) {
    const r = await Q(
      `INSERT INTO companies (legal_name, trade_name, tax_id, email, phone, website, address,
        city_id, country_id, postal_code, base_currency_id, fiscal_year_start_month, logo_url,
        is_active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9,$10,1,NULL,true,NOW(),NOW()) RETURNING id`,
      [
        faker.company.name(),
        faker.company.name(),
        faker.string.numeric(11),
        faker.internet.email(),
        faker.phone.number(),
        faker.internet.url(),
        faker.location.streetAddress(),
        pick(countries),
        faker.location.zipCode(),
        baseCurrency,
      ],
    );
    companies.push(r.rows[0].id);
  }

  const states = [];
  for (const co of countries) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO states (country_id, code, NAME, created_at)
         VALUES ($1,$2,$3,NOW()) RETURNING id`,
        [co, faker.location.state(), faker.location.state()],
      );
      states.push(r.rows[0].id);
    }
  }
  const cities = [];
  for (const st of states) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO cities (state_id, NAME, postal_code, created_at)
         VALUES ($1,$2,$3,NOW()) RETURNING id`,
        [st, faker.location.city(), faker.location.zipCode()],
      );
      cities.push(r.rows[0].id);
    }
  }

  // ================================================================
  // 4. SUCURSALES
  // ================================================================
  const branches = [];
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      const r = await Q(
        `INSERT INTO branches (company_id, code, NAME, address, city_id, phone, email,
          is_main, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          "SUC" + (i + 1),
          faker.company.name(),
          faker.location.streetAddress(),
          pick(cities),
          faker.phone.number(),
          faker.internet.email(),
          i === 0,
        ],
      );
      branches.push(r.rows[0].id);
    }
  }

  // ================================================================
  // 5. UNIDADES DE MEDIDA
  // ================================================================
  const uoms = [];
  for (const [code, name, cat] of [
    ["UN", "Unidad", "unit"],
    ["KG", "Kilogramo", "weight"],
    ["L", "Litro", "volume"],
    ["M", "Metro", "length"],
    ["PAQ", "Paquete", "unit"],
  ]) {
    const r = await Q(
      `INSERT INTO units_of_measure (code, NAME, category, is_active, created_at)
       VALUES ($1,$2,$3,true,NOW()) RETURNING id`,
      [code, name, cat],
    );
    uoms.push(r.rows[0].id);
  }

  // ================================================================
  // 6. BANCOS Y CUENTAS BANCARIAS
  // ================================================================
  const banks = [];
  for (let i = 0; i < 5; i++) {
    const r = await Q(
      `INSERT INTO banks (country_id, NAME, swift_code, is_active, created_at)
       VALUES ($1,$2,$3,true,NOW()) RETURNING id`,
      [
        pick(countries),
        faker.company.name(),
        "BICCODE" + faker.string.alphanumeric(3),
      ],
    );
    banks.push(r.rows[0].id);
  }

  const bankAccounts = [];
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      const r = await Q(
        `INSERT INTO bank_accounts (company_id, bank_id, account_name, account_number,
          iban, currency_id, gl_account_id, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,NULL,true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          pick(banks),
          faker.person.fullName(),
          faker.string.numeric(16),
          "ES" + faker.string.numeric(2) + faker.string.alphanumeric(20),
          pick(currencies),
        ],
      );
      bankAccounts.push(r.rows[0].id);
    }
  }

  // ================================================================
  // 7. USUARIOS
  // ================================================================
  const users = [];
  for (let i = 0; i < 15; i++) {
    const r = await Q(
      `INSERT INTO users (default_company_id, username, email, password_hash, full_name, phone,
        LANGUAGE, timezone, avatar_url, is_superadmin, is_active, two_factor_enabled,
        last_login_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,'es','UTC',NULL,$7,$8,false,NULL,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        faker.internet.username(),
        faker.internet.email(),
        "$2b$10$fakehash",
        faker.person.fullName(),
        faker.phone.number(),
        i === 0,
        bool(),
      ],
    );
    users.push(r.rows[0].id);
  }

  // ================================================================
  // 8. ROLES Y PERMISOS
  // ================================================================
  const roles = [];
  for (const comp of companies) {
    for (const name of [
      "Administrador",
      "Vendedor",
      "Contador",
      "Almacenista",
      "Compras",
    ]) {
      const r = await Q(
        `INSERT INTO roles (company_id, NAME, description, is_system, created_at, updated_at)
         VALUES ($1,$2,$3,$4,NOW(),NOW()) RETURNING id`,
        [comp, name, faker.lorem.sentence(), name === "Administrador"],
      );
      roles.push(r.rows[0].id);
    }
  }

  const perms = [];
  const permCodes = [
    "sales.order.create",
    "sales.order.read",
    "sales.invoice.create",
    "sales.invoice.read",
    "purchase.order.create",
    "purchase.order.read",
    "inventory.adjust",
    "inventory.read",
    "accounting.entry.create",
    "accounting.entry.read",
    "users.manage",
    "reports.read",
  ];
  for (const code of permCodes) {
    const r = await Q(
      `INSERT INTO permissions (code, module, description, created_at)
       VALUES ($1,$2,$3,NOW()) RETURNING id`,
      [code, code.split(".")[0], faker.lorem.sentence()],
    );
    perms.push(r.rows[0].id);
  }
  for (const role of roles) {
    const chosen = faker.helpers.arrayElements(perms, { min: 2, max: 5 });
    for (const p of chosen) {
      await Q(
        `INSERT INTO role_permissions (role_id, permission_id, created_at)
         VALUES ($1,$2,NOW()) ON CONFLICT DO NOTHING`,
        [role, p],
      );
    }
  }

  // ================================================================
  // 9. USER_ROLES Y USER_BRANCHES
  // ================================================================
  for (const u of users) {
    const comp = pick(companies);
    const role = pick(roles);
    await Q(
      `INSERT INTO user_roles (user_id, role_id, company_id, created_at)
       VALUES ($1,$2,$3,NOW()) ON CONFLICT DO NOTHING`,
      [u, role, comp],
    );
  }
  for (const u of users) {
    const b = pick(branches);
    await Q(
      `INSERT INTO user_branches (user_id, branch_id, is_default, created_at)
       VALUES ($1,$2,$3,NOW()) ON CONFLICT DO NOTHING`,
      [u, b, bool()],
    );
  }

  // ================================================================
  // 10. TÉRMINOS, MÉTODOS E IMPUESTOS DE PAGO
  // ================================================================
  const paymentTerms = [];
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO payment_terms (company_id, NAME, is_active, created_at, updated_at)
         VALUES ($1,$2,true,NOW(),NOW()) RETURNING id`,
        [comp, faker.lorem.word() + " días"],
      );
      paymentTerms.push(r.rows[0].id);
      for (let j = 0; j < 2; j++) {
        await Q(
          `INSERT INTO payment_term_lines (payment_term_id, SEQUENCE, percentage, days, created_at)
           VALUES ($1,$2,$3,$4,NOW())`,
          [
            r.rows[0].id,
            j + 1,
            faker.number.int({ min: 50, max: 100 }),
            faker.number.int({ min: 7, max: 90 }),
          ],
        );
      }
    }
  }

  const paymentMethods = [];
  for (const comp of companies) {
    for (const name of ["Efectivo", "Transferencia", "Tarjeta", "Cheque"]) {
      const r = await Q(
        `INSERT INTO payment_methods (company_id, code, NAME, method_type, is_active, created_at)
         VALUES ($1,$2,$3,$4,true,NOW()) RETURNING id`,
        [
          comp,
          name.toUpperCase().replace(" ", "_"),
          name,
          pick(["cash", "bank", "card", "check", "transfer"]),
        ],
      );
      paymentMethods.push(r.rows[0].id);
    }
  }

  const taxes = [];
  for (const comp of companies) {
    for (const [code, rate] of [
      ["IVA16", 16],
      ["IVA8", 8],
      ["EXENTO", 0],
    ]) {
      const r = await Q(
        `INSERT INTO taxes (company_id, code, NAME, tax_scope, tax_kind, rate_type, rate,
          is_price_included, account_id, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,'both','vat','percent',$4,false,NULL,true,NOW(),NOW()) RETURNING id`,
        [comp, code, code, rate],
      );
      taxes.push(r.rows[0].id);
    }
  }

  console.log(
    "Base (monedas, países, empresas, ciudades, sucursales, uom, bancos, cuentas, usuarios, roles, permisos, pagos, impuestos) OK",
  );

  // ================================================================
  // 11. SOCIOS DE NEGOCIO
  // ================================================================
  const partners = [];
  for (const comp of companies) {
    for (let i = 0; i < 12; i++) {
      const r = await Q(
        `INSERT INTO partners (company_id, code, partner_type, legal_name, trade_name, tax_id,
          category_id, is_customer, is_supplier, email, phone, mobile, website, currency_id,
          payment_term_id, price_list_id, credit_limit, salesperson_id, receivable_account_id,
          payable_account_id, notes, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,$8,$9,$10,$11,$12,$13,$14,NULL,$15,$16,NULL,NULL,NULL,
         true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          "P" + String(i + 1).padStart(3, "0"),
          pick(["person", "company"]),
          faker.company.name(),
          faker.company.name(),
          faker.string.numeric(11),
          bool(),
          bool(),
          faker.internet.email(),
          faker.phone.number(),
          faker.phone.number(),
          faker.internet.url(),
          pick(currencies),
          pick(paymentTerms),
          faker.number.int({ min: 0, max: 50000 }),
          pick(users),
        ],
      );
      partners.push(r.rows[0].id);
    }
  }

  for (const p of partners) {
    if (bool()) {
      await Q(
        `INSERT INTO partner_addresses (partner_id, address_type, address_line1, address_line2,
          city_id, country_id, postal_code, is_default, created_at, updated_at)
         VALUES ($1,'billing',$2,NULL,$3,$4,$5,true,NOW(),NOW())`,
        [
          p,
          faker.location.streetAddress(),
          pick(cities),
          pick(countries),
          faker.location.zipCode(),
        ],
      );
    }
    if (bool()) {
      await Q(
        `INSERT INTO partner_contacts (partner_id, full_name, job_title, email, phone, mobile,
          is_primary, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,true,NOW(),NOW())`,
        [
          p,
          faker.person.fullName(),
          faker.person.jobTitle(),
          faker.internet.email(),
          faker.phone.number(),
          faker.phone.number(),
        ],
      );
    }
  }

  // ================================================================
  // 12. PRODUCTOS
  // ================================================================
  const categories = [];
  for (const comp of companies) {
    for (let i = 0; i < 4; i++) {
      const r = await Q(
        `INSERT INTO product_categories (company_id, parent_id, code, NAME,
          income_account_id, expense_account_id, inventory_account_id, is_active,
          created_at, updated_at)
         VALUES ($1,NULL,$2,$3,NULL,NULL,NULL,true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          "CAT" + faker.string.alphanumeric(3).toUpperCase(),
          faker.commerce.department(),
        ],
      );
      categories.push(r.rows[0].id);
    }
  }

  const brands = [];
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO brands (company_id, NAME, created_at)
         VALUES ($1,$2,NOW()) RETURNING id`,
        [comp, faker.company.name()],
      );
      brands.push(r.rows[0].id);
    }
  }

  const attrValues = [];
  for (const comp of companies) {
    for (const [attr, vals] of [
      ["Color", ["Rojo", "Azul", "Verde", "Negro"]],
      ["Talla", ["S", "M", "L", "XL"]],
    ]) {
      const r = await Q(
        `INSERT INTO product_attributes (company_id, NAME, created_at)
         VALUES ($1,$2,NOW()) RETURNING id`,
        [comp, attr],
      );
      const attrId = r.rows[0].id;
      for (const v of vals) {
        const rv = await Q(
          `INSERT INTO product_attribute_values (attribute_id, VALUE, created_at)
           VALUES ($1,$2,NOW()) RETURNING id`,
          [attrId, v],
        );
        attrValues.push(rv.rows[0].id);
      }
    }
  }

  const products = [];
  for (const comp of companies) {
    for (let i = 0; i < 20; i++) {
      const r = await Q(
        `INSERT INTO products (company_id, sku, NAME, description, product_type,
          category_id, brand_id, uom_id, sale_uom_id, purchase_uom_id, tracking,
          cost_method, standard_cost, list_price, sale_tax_id, purchase_tax_id,
          income_account_id, expense_account_id, inventory_account_id, weight, volume,
          min_stock, max_stock, reorder_point, lead_time_days, is_sellable, is_purchasable,
          is_manufacturable, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'storable',$5,$6,$7,$7,$7,'none','average',$8,$9,$10,NULL,
         NULL,NULL,NULL,$11,$12,$13,$14,NULL,NULL,true,true,false,true,NOW(),NOW())
         RETURNING id`,
        [
          comp,
          "SKU" + faker.string.alphanumeric(6).toUpperCase(),
          faker.commerce.productName(),
          faker.commerce.productDescription(),
          pick(categories),
          pick(brands),
          pick(uoms),
          faker.number.int({ min: 1000, max: 99999 }),
          faker.number.int({ min: 5000, max: 50000 }),
          pick(taxes),
          faker.number.int({ min: 100, max: 5000 }),
          faker.number.int({ min: 100, max: 5000 }),
          faker.number.int({ min: 50, max: 2000 }),
          faker.number.int({ min: 50, max: 2000 }),
        ],
      );
      products.push(r.rows[0].id);
    }
  }

  const variants = [];
  for (const prod of products) {
    for (let i = 0; i < 2; i++) {
      const r = await Q(
        `INSERT INTO product_variants (product_id, sku, barcode, NAME, extra_price,
          COST, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$3,$4,$4,true,NOW(),NOW()) RETURNING id`,
        [
          prod,
          "VAR" + faker.string.alphanumeric(6).toUpperCase(),
          faker.number.int({ min: 1000000, max: 9999999 }),
          faker.number.int({ min: 0, max: 5000 }),
        ],
      );
      variants.push(r.rows[0].id);
      const chosenAttrs = faker.helpers.arrayElements(attrValues, {
        min: 1,
        max: 2,
      });
      for (const av of chosenAttrs) {
        await Q(
          `INSERT INTO variant_attribute_values (variant_id, attribute_value_id, created_at)
           VALUES ($1,$2,NOW())`,
          [r.rows[0].id, av],
        );
      }
    }
  }

  const priceLists = [];
  for (const comp of companies) {
    const r = await Q(
      `INSERT INTO price_lists (company_id, NAME, currency_id, list_type,
        valid_from, valid_to, is_active, created_at, updated_at)
       VALUES ($1,'Lista de precios',$2,'sales',CURRENT_DATE,NULL,true,NOW(),NOW())
       RETURNING id`,
      [comp, pick(currencies)],
    );
    priceLists.push(r.rows[0].id);
    for (const prod of products) {
      await Q(
        `INSERT INTO price_list_items (price_list_id, product_id, min_quantity,
          price, discount_pct, valid_from, valid_to, created_at)
         VALUES ($1,$2,1,$3,0,CURRENT_DATE,NULL,NOW())`,
        [r.rows[0].id, prod, faker.number.int({ min: 1000, max: 50000 })],
      );
    }
  }

  console.log("Socios, productos, variantes, atributos, listas de precios OK");

  // ================================================================
  // 13. RECURSOS HUMANOS
  // ================================================================
  const departments = [];
  for (const comp of companies) {
    for (let i = 0; i < 4; i++) {
      const r = await Q(
        `INSERT INTO departments (company_id, parent_id, code, NAME, manager_id,
          cost_center_id, is_active, created_at, updated_at)
         VALUES ($1,NULL,'DEP' || $2::text,$3,NULL,NULL,true,NOW(),NOW()) RETURNING id`,
        [comp, i + 1, faker.lorem.word() + " " + faker.lorem.word()],
      );
      departments.push(r.rows[0].id);
    }
  }

  const positions = [];
  for (const comp of companies) {
    for (let i = 0; i < 4; i++) {
      const r = await Q(
        `INSERT INTO job_positions (company_id, department_id, NAME, description,
          min_salary, max_salary, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          pick(departments),
          faker.person.jobTitle(),
          faker.lorem.sentence(),
          20000,
          60000,
        ],
      );
      positions.push(r.rows[0].id);
    }
  }

  const employees = [];
  for (const comp of companies) {
    for (let i = 0; i < 10; i++) {
      const r = await Q(
        `INSERT INTO employees (company_id, branch_id, user_id, employee_number,
          first_name, last_name, national_id, tax_id, social_security_number,
          birth_date, gender, marital_status, email, phone, address, city_id,
          department_id, position_id, manager_id, hire_date, termination_date,
          status, bank_id, bank_account_number, emergency_contact_name,
          emergency_contact_phone, created_at, updated_at)
         VALUES ($1,$2,NULL,$3,$4,$5,$6,$7,NULL,$8,$9,$10,$11,$12,$13,$14,$15,$16,
         NULL,$17,NULL,'active',$18,NULL,NULL,NULL,NOW(),NOW()) RETURNING id`,
        [
          comp,
          pick(branches),
          "EMP" + String(i + 1).padStart(4, "0"),
          faker.person.firstName(),
          faker.person.lastName(),
          faker.string.numeric(10),
          faker.string.numeric(11),
          faker.date.birthdate({ min: 18, max: 65 }).toISOString().slice(0, 10),
          pick(["male", "female", "other"]),
          faker.lorem.word(),
          faker.internet.email(),
          faker.phone.number(),
          faker.location.streetAddress(),
          pick(cities),
          pick(departments),
          pick(positions),
          faker.date.past(),
          pick(banks),
        ],
      );
      employees.push(r.rows[0].id);
    }
  }

  for (const emp of employees) {
    await Q(
      `INSERT INTO employee_contracts (employee_id, contract_type, start_date,
        end_date, salary, salary_period, currency_id, weekly_hours, status,
        created_at, updated_at)
       VALUES ($1,'indefinite',$2,NULL,$3,'monthly',$4,40,'active',NOW(),NOW())`,
      [
        emp,
        faker.date.past(),
        faker.number.int({ min: 20000, max: 60000 }),
        pick(currencies),
      ],
    );
  }

  // ================================================================
  // 14. INVENTARIO
  // ================================================================
  const warehouses = [];
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      const r = await Q(
        `INSERT INTO warehouses (company_id, branch_id, code, NAME, address,
          city_id, manager_id, is_active, created_at, updated_at)
         VALUES ($1,$2,'WH' || $3::text,$4,$5,$6,NULL,true,NOW(),NOW()) RETURNING id`,
        [
          comp,
          pick(branches),
          i + 1,
          faker.company.name(),
          faker.location.streetAddress(),
          pick(cities),
        ],
      );
      warehouses.push(r.rows[0].id);
    }
  }

  const locations = [];
  for (const wh of warehouses) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO warehouse_locations (warehouse_id, parent_id, code, NAME,
          location_type, is_active, created_at)
         VALUES ($1,NULL,'LOC' || $2::text,$3,'internal',true,NOW()) RETURNING id`,
        [wh, i + 1, faker.location.streetAddress()],
      );
      locations.push(r.rows[0].id);
    }
  }

  for (const prod of products) {
    for (const wh of warehouses) {
      const qty = faker.number.int({ min: 0, max: 1000 });
      await Q(
        `INSERT INTO stock_levels (product_id, variant_id, warehouse_id, location_id,
          lot_id, quantity, reserved_quantity, created_at, updated_at)
         VALUES ($1,NULL,$2,NULL,NULL,$3,0,NOW(),NOW())`,
        [prod, wh, qty],
      );
    }
  }

  const movementTypes = [
    "purchase_receipt",
    "sale_delivery",
    "adjustment_in",
    "adjustment_out",
    "transfer",
  ];
  for (let i = 0; i < 60; i++) {
    await Q(
      `INSERT INTO stock_movements (company_id, product_id, variant_id, lot_id, serial_id,
        from_location_id, to_location_id, from_warehouse_id, to_warehouse_id,
        movement_type, quantity, uom_id, unit_cost, movement_date, reference_type,
        reference_id, notes, created_by, created_at)
       VALUES ($1,$2,NULL,NULL,NULL,NULL,NULL,$3,$4,$5,$6,$7,$8,$9,NULL,NULL,NULL,$10,NOW())`,
      [
        pick(companies),
        pick(products),
        pick(warehouses),
        pick(warehouses),
        pick(movementTypes),
        faker.number.int({ min: 1, max: 100 }),
        pick(uoms),
        faker.number.int({ min: 100, max: 5000 }),
        faker.date.past(),
        pick(users),
      ],
    );
  }

  console.log("Recursos humanos e inventario OK");

  // ================================================================
  // 15. CRM
  // ================================================================
  const crmStages = [];
  for (const comp of companies) {
    for (let i = 0; i < 5; i++) {
      const r = await Q(
        `INSERT INTO crm_stages (company_id, NAME, SEQUENCE, probability, is_won, is_lost, created_at)
         VALUES ($1,'Etapa ' || ($2+1)::text,$3,$4,false,false,NOW()) RETURNING id`,
        [comp, i, i + 1, faker.number.int({ min: 0, max: 100 })],
      );
      crmStages.push(r.rows[0].id);
    }
  }
  const crmSources = [];
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      const r = await Q(
        `INSERT INTO crm_lead_sources (company_id, NAME, created_at)
         VALUES ($1,$2,NOW()) RETURNING id`,
        [comp, faker.company.name()],
      );
      crmSources.push(r.rows[0].id);
    }
  }
  const crmLeads = [];
  for (const comp of companies) {
    for (let i = 0; i < 8; i++) {
      const r = await Q(
        `INSERT INTO crm_leads (company_id, NAME, contact_name, email, phone,
          source_id, owner_id, status, partner_id, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NULL,$9,NOW(),NOW()) RETURNING id`,
        [
          comp,
          faker.company.name(),
          faker.person.fullName(),
          faker.internet.email(),
          faker.phone.number(),
          pick(crmSources),
          pick(users),
          pick(["new", "contacted", "qualified", "converted", "discarded"]),
          faker.lorem.sentence(),
        ],
      );
      crmLeads.push(r.rows[0].id);
    }
  }
  const crmOpps = [];
  for (const lead of crmLeads) {
    if (bool()) {
      const r = await Q(
        `INSERT INTO crm_opportunities (company_id, lead_id, partner_id, NAME,
          stage_id, owner_id, expected_revenue, currency_id, probability,
          expected_close_date, status, closed_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'open',NULL,NOW(),NOW()) RETURNING id`,
        [
          pick(companies),
          lead,
          pick(partners),
          faker.lorem.words(3),
          pick(crmStages),
          pick(users),
          faker.number.int({ min: 5000, max: 100000 }),
          pick(currencies),
          faker.number.int({ min: 0, max: 100 }),
          faker.date.future(),
        ],
      );
      crmOpps.push(r.rows[0].id);
    }
  }
  for (let i = 0; i < 30; i++) {
    await Q(
      `INSERT INTO crm_activities (company_id, activity_type, subject, description,
        due_date, status, assigned_to, partner_id, lead_id, opportunity_id,
        completed_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,NULL,$9,NOW(),NOW())`,
      [
        pick(companies),
        pick(["call", "email", "meeting", "task", "visit", "other"]),
        faker.lorem.words(4),
        faker.lorem.sentence(),
        faker.date.future(),
        pick(["planned", "done", "cancelled"]),
        pick(users),
        pick(crmLeads),
        bool() ? faker.date.past() : null,
      ],
    );
  }

  // ================================================================
  // 16. COMPRAS
  // ================================================================
  const purchaseOrderIds = [];
  for (let i = 0; i < 15; i++) {
    const comp = pick(companies);
    const r = await Q(
      `INSERT INTO purchase_orders (company_id, branch_id, order_number, supplier_id,
        order_date, expected_date, warehouse_id, currency_id, exchange_rate,
        payment_term_id, status, subtotal, discount_total, tax_total, total,
        notes, created_by, created_at, updated_at)
       VALUES ($1,$2,'PO' || $3::text,$4,CURRENT_DATE,CURRENT_DATE + 7,$5,$6,1,$7,
         'confirmed',$8,0,$9,$10,NULL,$11,NOW(),NOW()) RETURNING id`,
      [
        comp,
        pick(branches),
        i + 1,
        pick(partners),
        pick(warehouses),
        pick(currencies),
        pick(paymentTerms),
        faker.number.int({ min: 1000, max: 50000 }),
        faker.number.int({ min: 1000, max: 5000 }),
        faker.number.int({ min: 2000, max: 60000 }),
        pick(users),
      ],
    );
    purchaseOrderIds.push(r.rows[0].id);
    for (let j = 0; j < 3; j++) {
      const prod = pick(products);
      const qty = faker.number.int({ min: 1, max: 50 });
      const price = faker.number.int({ min: 1000, max: 20000 });
      await Q(
        `INSERT INTO purchase_order_lines (purchase_order_id, line_number, product_id,
          quantity, uom_id, unit_price, discount_pct, tax_id, subtotal, tax_amount,
          total, received_quantity, invoiced_quantity, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,$9,$10,0,0,NOW())`,
        [
          r.rows[0].id,
          j + 1,
          prod,
          qty,
          pick(uoms),
          price,
          pick(taxes),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 2000, max: 40000 }),
        ],
      );
    }
  }

  // ================================================================
  // 17. VENTAS
  // ================================================================
  const salesOrderIds = [];
  for (let i = 0; i < 20; i++) {
    const comp = pick(companies);
    const r = await Q(
      `INSERT INTO sales_orders (company_id, branch_id, order_number, customer_id,
        order_date, delivery_date, channel, warehouse_id, currency_id,
        price_list_id, payment_term_id, status, subtotal, discount_total, tax_total,
        total, notes, created_by, created_at, updated_at)
       VALUES ($1,$2,'SO' || $3::text,$4,CURRENT_DATE,CURRENT_DATE + 5,'direct',$5,$6,
         $7,$8,'confirmed',$9,0,$10,$11,NULL,$12,NOW(),NOW()) RETURNING id`,
      [
        comp,
        pick(branches),
        i + 1,
        pick(partners),
        pick(warehouses),
        pick(currencies),
        pick(priceLists),
        pick(paymentTerms),
        faker.number.int({ min: 2000, max: 80000 }),
        faker.number.int({ min: 2000, max: 80000 }),
        faker.number.int({ min: 3000, max: 90000 }),
        pick(users),
      ],
    );
    salesOrderIds.push(r.rows[0].id);
    for (let j = 0; j < 3; j++) {
      const prod = pick(products);
      const qty = faker.number.int({ min: 1, max: 30 });
      const price = faker.number.int({ min: 1000, max: 20000 });
      await Q(
        `INSERT INTO sales_order_lines (sales_order_id, line_number, product_id,
          quantity, uom_id, unit_price, unit_cost, discount_pct, tax_id, subtotal,
          tax_amount, total, delivered_quantity, invoiced_quantity, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$6,0,$7,$8,$9,$10,0,0,NOW())`,
        [
          r.rows[0].id,
          j + 1,
          prod,
          qty,
          pick(uoms),
          price,
          pick(taxes),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 2000, max: 40000 }),
        ],
      );
    }
    if (bool()) {
      await Q(
        `INSERT INTO delivery_notes (company_id, delivery_number, sales_order_id,
          customer_id, warehouse_id, shipping_address_id, delivery_date, status,
          notes, delivered_by, created_at, updated_at)
         VALUES ($1,'DN' || $2::text,$3,$4,$5,NULL,CURRENT_DATE,'delivered',NULL,
         $6,NOW(),NOW())`,
        [
          comp,
          i + 1,
          r.rows[0].id,
          pick(partners),
          pick(warehouses),
          pick(users),
        ],
      );
    }
  }

  // ================================================================
  // 18. FACTURAS
  // ================================================================
  const invoiceIds = [];
  for (let i = 0; i < 18; i++) {
    const comp = pick(companies);
    const r = await Q(
      `INSERT INTO invoices (company_id, branch_id, invoice_type, invoice_number,
        partner_id, invoice_date, due_date, currency_id, payment_term_id, status,
        subtotal, discount_total, tax_total, total, amount_paid, amount_due,
        journal_entry_id, notes, created_by, created_at, updated_at)
       VALUES ($1,$2,'customer_invoice','INV' || $3::text,$4,CURRENT_DATE,
         CURRENT_DATE + 30,$5,$6,'posted',$7,0,$8,$9,0,$9,NULL,NULL,$10,NOW(),NOW())
       RETURNING id`,
      [
        comp,
        pick(branches),
        i + 1,
        pick(partners),
        pick(currencies),
        pick(paymentTerms),
        faker.number.int({ min: 2000, max: 80000 }),
        faker.number.int({ min: 2000, max: 80000 }),
        faker.number.int({ min: 3000, max: 90000 }),
        pick(users),
      ],
    );
    invoiceIds.push(r.rows[0].id);
    for (let j = 0; j < 2; j++) {
      await Q(
        `INSERT INTO invoice_lines (invoice_id, line_number, product_id, description,
          quantity, uom_id, unit_price, discount_pct, tax_id, subtotal, tax_amount,
          total, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,NOW())`,
        [
          r.rows[0].id,
          j + 1,
          pick(products),
          faker.commerce.productName(),
          faker.number.int({ min: 1, max: 20 }),
          pick(uoms),
          faker.number.int({ min: 1000, max: 20000 }),
          pick(taxes),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 1000, max: 20000 }),
          faker.number.int({ min: 2000, max: 40000 }),
        ],
      );
    }
  }

  // ================================================================
  // 19. ASIENTOS CONTABLES
  // ================================================================
  let accounts = await Q(
    `SELECT id FROM chart_of_accounts WHERE is_active = true LIMIT 20`,
  );
  let acctIds = accounts.rows.map((r) => r.id);
  if (acctIds.length === 0) {
    for (const comp of companies) {
      const r = await Q(
        `INSERT INTO chart_of_accounts (company_id, code, NAME, account_type,
          normal_balance, is_postable, is_active, created_at, updated_at)
         VALUES ($1,'1000','Caja','asset','debit',true,true,NOW(),NOW()) RETURNING id`,
        [comp],
      );
      acctIds.push(r.rows[0].id);
    }
  }

  const journals = [];
  for (const comp of companies) {
    for (const [code, name, type] of [
      ["VENTAS", "Ventas", "sales"],
      ["COMPRAS", "Compras", "purchase"],
      ["BANCO", "Banco", "bank"],
      ["GENERAL", "General", "general"],
    ]) {
      const r = await Q(
        `INSERT INTO journals (company_id, code, NAME, journal_type, default_account_id,
          is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,NULL,true,NOW(),NOW()) RETURNING id`,
        [comp, code, name, type],
      );
      journals.push(r.rows[0].id);
    }
  }

  for (let i = 0; i < 25; i++) {
    const comp = pick(companies);
    const r = await Q(
      `INSERT INTO journal_entries (company_id, journal_id, period_id, entry_number,
        entry_date, reference, description, status, source_type, source_id,
        currency_id, exchange_rate, total_debit, total_credit, posted_by, posted_at,
        created_by, created_at, updated_at)
       VALUES ($1,$2,NULL,'JE' || $3::text,CURRENT_DATE,NULL,NULL,'posted',NULL,NULL,
         $4,1,$5,$5,NULL,NULL,NULL,NOW(),NOW()) RETURNING id`,
      [
        comp,
        pick(journals.filter(() => true)),
        i + 1,
        pick(currencies),
        faker.number.int({ min: 5000, max: 50000 }),
      ],
    );
    const jeId = r.rows[0].id;
    for (let j = 0; j < 2; j++) {
      await Q(
        `INSERT INTO journal_entry_lines (entry_id, account_id, partner_id, description,
          debit, credit, created_at)
         VALUES ($1,$2,NULL,$3,$4,0,NOW())`,
        [
          jeId,
          pick(acctIds),
          faker.lorem.sentence(),
          faker.number.int({ min: 1000, max: 20000 }),
        ],
      );
      await Q(
        `INSERT INTO journal_entry_lines (entry_id, account_id, partner_id, description,
          debit, credit, created_at)
         VALUES ($1,$2,NULL,$3,0,$4,NOW())`,
        [
          jeId,
          pick(acctIds),
          faker.lorem.sentence(),
          faker.number.int({ min: 1000, max: 20000 }),
        ],
      );
    }
  }

  console.log("CRM, compras, ventas, facturas y asientos contables OK");

  // ================================================================
  // 20. TABLAS RESTANTES - PARTE A
  // ================================================================
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO cost_centers (company_id, parent_id, code, NAME, is_active, created_at, updated_at)
         VALUES ($1,NULL,'CC' || $2::text,$3,true,NOW(),NOW())`,
        [comp, i + 1, faker.company.name()],
      );
    }
  }
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO work_centers (company_id, warehouse_id, code, NAME, capacity_per_hour, cost_per_hour, is_active, created_at, updated_at)
         VALUES ($1,$2,'WC' || $3::text,$4,$5,$6,true,NOW(),NOW())`,
        [
          comp,
          pick(warehouses),
          i + 1,
          faker.company.name(),
          rDec(10, 100),
          rDec(5, 50),
        ],
      );
    }
  }
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO carriers (company_id, NAME, tax_id, phone, email, tracking_url, is_active, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,true,NOW())`,
        [
          comp,
          faker.company.name(),
          faker.string.numeric(11),
          faker.phone.number(),
          faker.internet.email(),
          faker.internet.url(),
        ],
      );
    }
  }
  for (const comp of companies) {
    for (let i = 0; i < 5; i++) {
      await Q(
        `INSERT INTO tags (company_id, NAME, color, created_at)
         VALUES ($1,$2,$3,NOW())`,
        [comp, faker.lorem.word(), faker.color.rgb()],
      );
    }
  }
  for (const comp of companies) {
    for (const dt of ["sales_order", "invoice", "purchase_order"]) {
      await Q(
        `INSERT INTO document_sequences (company_id, branch_id, document_type, prefix, suffix, next_number, padding, reset_period, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,NULL,1,6,'never',true,NOW(),NOW())`,
        [comp, pick(branches), dt, dt.substring(0, 3).toUpperCase()],
      );
    }
  }
  for (const comp of companies) {
    for (const [mod, key, val, vt] of [
      ["general", "company_name", faker.company.name(), "string"],
      ["sales", "default_payment_term", "30 dias", "string"],
      ["inventory", "low_stock_alert", "true", "boolean"],
    ]) {
      await Q(
        `INSERT INTO settings (company_id, module, KEY, VALUE, value_type, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,NOW(),NOW())`,
        [comp, mod, key, val, vt],
      );
    }
  }

  // fiscal_years y fiscal_periods
  const fiscalYearIds = [];
  for (const comp of companies) {
    const r = await Q(
      `INSERT INTO fiscal_years (company_id, NAME, start_date, end_date, status, created_at, updated_at)
       VALUES ($1,'Ejercicio 2027','2027-01-01','2027-12-31','open',NOW(),NOW()) RETURNING id`,
      [comp],
    );
    fiscalYearIds.push(r.rows[0].id);
  }
  for (const fy of fiscalYearIds) {
    for (let m = 1; m <= 12; m++) {
      const start = new Date(2027, m - 1, 1);
      const end = new Date(2027, m, 0);
      await Q(
        `INSERT INTO fiscal_periods (fiscal_year_id, NAME, start_date, end_date, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'open',NOW(),NOW())`,
        [
          fy,
          start.toLocaleString("es-ES", { month: "long" }),
          start.toISOString().slice(0, 10),
          end.toISOString().slice(0, 10),
        ],
      );
    }
  }

  // attachments, notes, taggables
  const attachTables = [
    "partners",
    "products",
    "purchase_orders",
    "sales_orders",
    "invoices",
  ];
  const tagIds = await getIds(`SELECT id FROM tags`);
  for (let i = 0; i < 20; i++) {
    await Q(
      `INSERT INTO attachments (company_id, table_name, record_id, file_name, mime_type, file_size, storage_path, uploaded_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())`,
      [
        pick(companies),
        pick(attachTables),
        pick(partners),
        faker.system.fileName(),
        "application/pdf",
        rInt(1000, 5000000),
        "/storage/" + faker.system.fileName(),
        pick(users),
      ],
    );
  }
  for (let i = 0; i < 30; i++) {
    await Q(
      `INSERT INTO notes (company_id, table_name, record_id, body, is_internal, author_id, created_at, updated_at)
       VALUES ($1,$2,$3,$4,true,$5,NOW(),NOW())`,
      [
        pick(companies),
        pick(attachTables),
        pick(partners),
        faker.lorem.sentence(),
        pick(users),
      ],
    );
  }
  for (let i = 0; i < 40; i++) {
    await Q(
      `INSERT INTO taggables (tag_id, table_name, record_id, created_at)
       VALUES ($1,$2,$3,NOW())`,
      [pick(tagIds), pick(attachTables), pick(partners)],
    );
  }

  // approval_workflows, steps, requests
  const approvalWorkflowIds = [];
  for (const comp of companies) {
    for (const dt of ["purchase_order", "expense_report"]) {
      const r = await Q(
        `INSERT INTO approval_workflows (company_id, document_type, NAME, min_amount, max_amount, is_active, created_at)
         VALUES ($1,$2,$3,$4,$5,true,NOW()) RETURNING id`,
        [
          comp,
          dt,
          faker.lorem.words(3),
          rDec(1000, 10000),
          rDec(10000, 100000),
        ],
      );
      approvalWorkflowIds.push(r.rows[0].id);
    }
  }
  const roleIds = await getIds(`SELECT id FROM roles`);
  for (const wf of approvalWorkflowIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO approval_workflow_steps (workflow_id, step_order, approver_role_id, approver_user_id, created_at)
         VALUES ($1,$2,$3,$4,NOW())`,
        [wf, i + 1, pick(roleIds), pick(users)],
      );
    }
  }
  const approvalStepIds = await getIds(
    `SELECT id FROM approval_workflow_steps`,
  );
  for (let i = 0; i < 15; i++) {
    await Q(
      `INSERT INTO approval_requests (company_id, workflow_id, step_id, table_name, record_id, requested_by, approver_id, status, COMMENTS, decided_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,NOW(),NOW())`,
      [
        pick(companies),
        pick(approvalWorkflowIds),
        pick(approvalStepIds),
        "purchase_orders",
        pick(purchaseOrderIds),
        pick(users),
        pick(users),
        pick(["pending", "approved", "rejected"]),
        faker.lorem.sentence(),
      ],
    );
  }

  // notifications, email_templates
  for (let i = 0; i < 40; i++) {
    await Q(
      `INSERT INTO notifications (user_id, title, message, link_table, link_id, is_read, read_at, created_at)
       VALUES ($1,$2,$3,NULL,NULL,$4,NULL,NOW())`,
      [pick(users), faker.lorem.words(5), faker.lorem.sentence(), bool()],
    );
  }
  for (const comp of companies) {
    for (const code of [
      "order_confirmed",
      "invoice_issued",
      "payment_received",
    ]) {
      await Q(
        `INSERT INTO email_templates (company_id, code, subject, body_html, LANGUAGE, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'es',true,NOW(),NOW())`,
        [comp, code, faker.lorem.words(5), faker.lorem.paragraphs(2)],
      );
    }
  }

  // exchange_rates, uom_conversions
  for (const cur of currencies) {
    for (let d = 0; d < 5; d++) {
      const date = new Date(2027, 0, d + 1).toISOString().slice(0, 10);
      await Q(
        `INSERT INTO exchange_rates (currency_id, rate_date, rate, created_at)
         VALUES ($1,$2,$3,NOW())`,
        [cur, date, rDec(1, 1000)],
      );
    }
  }
  for (let i = 0; i < 10; i++) {
    await Q(
      `INSERT INTO uom_conversions (from_uom_id, to_uom_id, factor, created_at)
       VALUES ($1,$2,$3,NOW()) ON CONFLICT (from_uom_id, to_uom_id) DO NOTHING`,
      [pick(uoms), pick(uoms), rDec(1, 100)],
    );
  }

  // bank_statements y bank_statement_lines
  const bankStatementIds = [];
  for (const ba of bankAccounts) {
    const r = await Q(
      `INSERT INTO bank_statements (bank_account_id, statement_date, opening_balance, closing_balance, status, created_at, updated_at)
       VALUES ($1,CURRENT_DATE,$2,$2,'open',NOW(),NOW()) RETURNING id`,
      [ba, rDec(1000, 100000)],
    );
    bankStatementIds.push(r.rows[0].id);
  }
  for (const bs of bankStatementIds) {
    for (let i = 0; i < 5; i++) {
      await Q(
        `INSERT INTO bank_statement_lines (statement_id, transaction_date, description, reference, amount, partner_id, payment_id, journal_entry_line_id, is_reconciled, created_at)
         VALUES ($1,CURRENT_DATE,$2,$3,$4,NULL,NULL,NULL,false,NOW())`,
        [
          bs,
          faker.lorem.sentence(),
          faker.string.alphanumeric(10),
          rDec(-5000, 5000),
        ],
      );
    }
  }

  // api_keys, audit_logs
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO api_keys (company_id, user_id, NAME, key_hash, scopes, expires_at, last_used_at, is_active, created_at)
         VALUES ($1,$2,$3,$4,$5,NULL,NULL,true,NOW())`,
        [
          comp,
          pick(users),
          faker.company.name(),
          faker.string.alphanumeric(64),
          "read,write",
        ],
      );
    }
  }
  const auditActions = [
    "create",
    "update",
    "delete",
    "login",
    "logout",
    "export",
    "other",
  ];
  for (let i = 0; i < 50; i++) {
    await Q(
      `INSERT INTO audit_logs (company_id, user_id, ACTION, table_name, record_id, old_values, new_values, ip_address, created_at)
       VALUES ($1,$2,$3,$4,$5,'{}','{}',$6,NOW())`,
      [
        pick(companies),
        pick(users),
        pick(auditActions),
        pick(attachTables),
        pick(partners),
        faker.internet.ipv4(),
      ],
    );
  }

  // product_barcodes, product_images, product_suppliers
  for (const prod of products) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO product_barcodes (product_id, variant_id, barcode, uom_id, created_at)
         VALUES ($1,NULL,$2,$3,NOW())`,
        [prod, faker.string.numeric(13), pick(uoms)],
      );
    }
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO product_images (product_id, url, is_main, sort_order, created_at)
         VALUES ($1,$2,$3,$4,NOW())`,
        [prod, "/images/" + faker.system.fileName(), i === 0, i],
      );
    }
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO product_suppliers (product_id, supplier_id, supplier_sku, price, currency_id, min_quantity, lead_time_days, is_preferred, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),NOW())`,
        [
          prod,
          pick(partners),
          "SKU" + faker.string.alphanumeric(6),
          rDec(100, 10000),
          pick(currencies),
          rDec(1, 100),
          rInt(1, 30),
          bool(),
        ],
      );
    }
  }

  // lots y serial_numbers
  let lotIds = [];
  for (const prod of products) {
    for (let i = 0; i < 2; i++) {
      const r = await Q(
        `INSERT INTO lots (product_id, variant_id, lot_number, manufacture_date, expiry_date, supplier_id, created_at)
         VALUES ($1,NULL,'LOT' || $2::text,$3,$4,$5,NOW()) RETURNING id`,
        [
          prod,
          i + 1,
          faker.date.past().toISOString().slice(0, 10),
          faker.date.future().toISOString().slice(0, 10),
          pick(partners),
        ],
      );
      lotIds.push(r.rows[0].id);
    }
  }
  for (const prod of products) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO serial_numbers (product_id, variant_id, lot_id, serial_number, status, created_at)
         VALUES ($1,NULL,$2,$3,$4,NOW())`,
        [
          prod,
          pick(lotIds),
          "SN" + faker.string.alphanumeric(10),
          pick(["in_stock", "sold", "reserved"]),
        ],
      );
    }
  }

  // stock_valuation_layers
  for (const prod of products) {
    await Q(
      `INSERT INTO stock_valuation_layers (product_id, variant_id, stock_movement_id, quantity, remaining_quantity, unit_cost, total_value, created_at)
       VALUES ($1,NULL,NULL,$2,$2,$3,$4,NOW())`,
      [prod, rDec(1, 1000), rDec(100, 100000), rDec(100, 100000)],
    );
  }

  // stock_transfers y líneas
  let stockTransferIds = [];
  for (let i = 0; i < 10; i++) {
    const r = await Q(
      `INSERT INTO stock_transfers (company_id, transfer_number, from_warehouse_id, to_warehouse_id, transfer_date, status, notes, created_by, created_at, updated_at)
       VALUES ($1,'TR' || $2::text,$3,$4,CURRENT_DATE,$5,$6,$7,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(warehouses),
        pick(warehouses),
        pick(["draft", "confirmed", "in_transit", "received", "cancelled"]),
        faker.lorem.sentence(),
        pick(users),
      ],
    );
    stockTransferIds.push(r.rows[0].id);
  }
  for (const st of stockTransferIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO stock_transfer_lines (transfer_id, product_id, variant_id, lot_id, quantity, received_quantity, uom_id, created_at)
         VALUES ($1,$2,NULL,NULL,$3,0,$4,NOW())`,
        [st, pick(products), rDec(1, 100), pick(uoms)],
      );
    }
  }

  // inventory_adjustments y líneas
  let inventoryAdjustmentIds = [];
  for (let i = 0; i < 10; i++) {
    const r = await Q(
      `INSERT INTO inventory_adjustments (company_id, adjustment_number, warehouse_id, adjustment_type, adjustment_date, status, reason, journal_entry_id, created_by, created_at, updated_at)
       VALUES ($1,'ADJ' || $2::text,$3,$4,CURRENT_DATE,$5,$6,NULL,$7,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(warehouses),
        pick(["count", "damage", "loss", "found", "expiry", "other"]),
        pick(["draft", "in_progress", "validated", "cancelled"]),
        faker.lorem.sentence(),
        pick(users),
      ],
    );
    inventoryAdjustmentIds.push(r.rows[0].id);
  }
  for (const adj of inventoryAdjustmentIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO inventory_adjustment_lines (adjustment_id, product_id, variant_id, location_id, lot_id, system_quantity, counted_quantity, difference, unit_cost, created_at)
         VALUES ($1,$2,NULL,$3,NULL,$4,$4,0,$5,NOW())`,
        [adj, pick(products), pick(locations), rDec(0, 1000), rDec(1, 5000)],
      );
    }
  }

  // purchase_requisitions y líneas
  let purchaseRequisitionIds = [];
  for (let i = 0; i < 8; i++) {
    const r = await Q(
      `INSERT INTO purchase_requisitions (company_id, branch_id, requisition_number, requested_by, department_id, request_date, required_date, status, notes, created_at, updated_at)
       VALUES ($1,$2,'REQ' || $3::text,$4,$5,CURRENT_DATE,CURRENT_DATE + 7,$6,$7,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        pick(branches),
        i + 1,
        pick(users),
        pick(departments),
        pick([
          "draft",
          "submitted",
          "approved",
          "rejected",
          "ordered",
          "cancelled",
        ]),
        faker.lorem.sentence(),
      ],
    );
    purchaseRequisitionIds.push(r.rows[0].id);
  }
  for (const pr of purchaseRequisitionIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO purchase_requisition_lines (requisition_id, product_id, variant_id, description, quantity, uom_id, estimated_price, created_at)
         VALUES ($1,$2,NULL,$3,$4,$5,$6,NOW())`,
        [
          pr,
          pick(products),
          faker.lorem.sentence(),
          rDec(1, 500),
          pick(uoms),
          rDec(100, 10000),
        ],
      );
    }
  }

  // goods_receipts y líneas
  const goodsReceiptIds = [];
  for (let i = 0; i < 10; i++) {
    const r = await Q(
      `INSERT INTO goods_receipts (company_id, receipt_number, purchase_order_id, supplier_id,
        warehouse_id, receipt_date, supplier_document, status, received_by, created_at, updated_at)
       VALUES ($1,'GR' || $2::text,$3,$4,$5,CURRENT_DATE,NULL,'received',$6,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(purchaseOrderIds),
        pick(partners),
        pick(warehouses),
        pick(users),
      ],
    );
    goodsReceiptIds.push(r.rows[0].id);
  }
  const purchaseOrderLineIds = await getIds(
    `SELECT id FROM purchase_order_lines`,
  );
  for (const gr of goodsReceiptIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO goods_receipt_lines (goods_receipt_id, purchase_order_line_id, product_id, variant_id, location_id, lot_id, quantity, uom_id, unit_cost, created_at)
         VALUES ($1,$2,$3,NULL,$4,$5,$6,$7,$8,NOW())`,
        [
          gr,
          pick(purchaseOrderLineIds),
          pick(products),
          pick(locations),
          pick(lotIds),
          rDec(1, 100),
          pick(uoms),
          rDec(100, 10000),
        ],
      );
    }
  }

  // purchase_returns y líneas
  let purchaseReturnIds = [];
  for (let i = 0; i < 5; i++) {
    const r = await Q(
      `INSERT INTO purchase_returns (company_id, return_number, supplier_id, goods_receipt_id, warehouse_id, return_date, reason, status, created_at, updated_at)
       VALUES ($1,'RET' || $2::text,$3,$4,$5,CURRENT_DATE,$6,$7,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(partners),
        pick(goodsReceiptIds),
        pick(warehouses),
        faker.lorem.sentence(),
        pick(["draft", "confirmed", "cancelled"]),
      ],
    );
    purchaseReturnIds.push(r.rows[0].id);
  }
  for (const pr of purchaseReturnIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO purchase_return_lines (purchase_return_id, product_id, variant_id, lot_id, quantity, uom_id, unit_cost, created_at)
         VALUES ($1,$2,NULL,NULL,$3,$4,$5,NOW())`,
        [pr, pick(products), rDec(1, 100), pick(uoms), rDec(100, 10000)],
      );
    }
  }

  // sales_quotations y líneas
  let salesQuotationIds = [];
  for (let i = 0; i < 12; i++) {
    const r = await Q(
      `INSERT INTO sales_quotations (company_id, branch_id, quotation_number, customer_id, opportunity_id, salesperson_id, quotation_date, valid_until, currency_id, exchange_rate, price_list_id, payment_term_id, status, subtotal, discount_total, tax_total, total, terms, notes, created_by, created_at, updated_at)
       VALUES ($1,$2,'QT' || $3::text,$4,$5,$6,CURRENT_DATE,CURRENT_DATE + 30,$7,1,$8,$9,'draft',$10,0,$11,$12,NULL,NULL,$13,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        pick(branches),
        i + 1,
        pick(partners),
        pick(crmOpps),
        pick(users),
        pick(currencies),
        pick(priceLists),
        pick(paymentTerms),
        rDec(1000, 50000),
        rDec(1000, 50000),
        rDec(2000, 60000),
        pick(users),
      ],
    );
    salesQuotationIds.push(r.rows[0].id);
  }
  for (const sq of salesQuotationIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO sales_quotation_lines (quotation_id, line_number, product_id, variant_id, description, quantity, uom_id, unit_price, discount_pct, tax_id, subtotal, tax_amount, total, created_at)
         VALUES ($1,$2,$3,NULL,$4,$5,$6,$7,0,$8,$9,$10,$11,NOW())`,
        [
          sq,
          i + 1,
          pick(products),
          faker.lorem.sentence(),
          rDec(1, 50),
          pick(uoms),
          rDec(100, 20000),
          pick(taxes),
          rDec(100, 20000),
          rDec(100, 20000),
          rDec(200, 40000),
        ],
      );
    }
  }

  // delivery_note_lines
  const deliveryNoteIds = await getIds(`SELECT id FROM delivery_notes`);
  for (const dn of deliveryNoteIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO delivery_note_lines (delivery_note_id, sales_order_line_id, product_id, variant_id, location_id, lot_id, serial_id, quantity, uom_id, created_at)
         VALUES ($1,NULL,$2,NULL,$3,NULL,NULL,$4,$5,NOW())`,
        [dn, pick(products), pick(locations), rDec(1, 50), pick(uoms)],
      );
    }
  }

  // sales_returns y líneas
  let salesReturnIds = [];
  for (let i = 0; i < 5; i++) {
    const r = await Q(
      `INSERT INTO sales_returns (company_id, return_number, customer_id, delivery_note_id, sales_order_id, warehouse_id, return_date, reason, status, created_at, updated_at)
       VALUES ($1,'SRET' || $2::text,$3,$4,$5,$6,CURRENT_DATE,$7,$8,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(partners),
        pick(deliveryNoteIds),
        pick(salesOrderIds),
        pick(warehouses),
        faker.lorem.sentence(),
        pick(["draft", "confirmed", "received", "cancelled"]),
      ],
    );
    salesReturnIds.push(r.rows[0].id);
  }
  for (const sr of salesReturnIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO sales_return_lines (sales_return_id, product_id, variant_id, lot_id, quantity, uom_id, unit_price, created_at)
         VALUES ($1,$2,NULL,NULL,$3,$4,$5,NOW())`,
        [sr, pick(products), rDec(1, 100), pick(uoms), rDec(100, 10000)],
      );
    }
  }

  // pos_sessions
  const cashRegisterIds = await getIds(`SELECT id FROM cash_registers`);
  for (const cr of cashRegisterIds) {
    await Q(
      `INSERT INTO pos_sessions (company_id, cash_register_id, opened_by, closed_by, opened_at, closed_at, opening_balance, closing_balance, expected_balance, status, notes, created_at)
       VALUES ($1,$2,$3,NULL,NOW(),NULL,$4,NULL,$4,'open',NULL,NOW())`,
      [pick(companies), cr, pick(users), rDec(100, 5000)],
    );
  }

  // projects y project_tasks
  let projectIds = [];
  for (let i = 0; i < 8; i++) {
    const r = await Q(
      `INSERT INTO projects (company_id, code, NAME, description, customer_id, manager_id, cost_center_id, start_date, end_date, budget_amount, currency_id, status, created_at, updated_at)
       VALUES ($1,'PRJ' || $2::text,$3,$4,$5,$6,$7,CURRENT_DATE,CURRENT_DATE + 90,$8,$9,'planned',NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        faker.lorem.words(3),
        faker.lorem.sentence(),
        pick(partners),
        pick(employees),
        pick(await getIds(`SELECT id FROM cost_centers`)),
        rDec(10000, 500000),
        pick(currencies),
      ],
    );
    projectIds.push(r.rows[0].id);
  }
  const projectTaskIds = [];
  for (const pj of projectIds) {
    for (let i = 0; i < 4; i++) {
      const r = await Q(
        `INSERT INTO project_tasks (project_id, parent_id, NAME, description, assigned_to, priority, status, planned_hours, start_date, due_date, completed_at, created_at, updated_at)
         VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,CURRENT_DATE,CURRENT_DATE + 7,NULL,NOW(),NOW()) RETURNING id`,
        [
          pj,
          faker.lorem.words(3),
          faker.lorem.sentence(),
          pick(employees),
          pick(["low", "medium", "high", "urgent"]),
          pick(["todo", "in_progress", "review", "done", "cancelled"]),
          rDec(1, 40),
        ],
      );
      projectTaskIds.push(r.rows[0].id);
    }
  }

  // timesheets
  for (let i = 0; i < 30; i++) {
    await Q(
      `INSERT INTO timesheets (employee_id, project_id, task_id, work_date, hours, description, is_billable, invoice_id, created_at)
       VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,true,NULL,NOW())`,
      [
        pick(employees),
        pick(projectIds),
        pick(projectTaskIds),
        rDec(1, 8),
        faker.lorem.sentence(),
      ],
    );
  }

  // asset_categories y fixed_assets
  const assetCategoryIds = [];
  for (const comp of companies) {
    const r = await Q(
      `INSERT INTO asset_categories (company_id, NAME, depreciation_method, useful_life_months, asset_account_id, depreciation_account_id, accumulated_depr_account_id, created_at)
       VALUES ($1,$2,'straight_line',$3,$4,$5,$6,NOW()) RETURNING id`,
      [
        comp,
        faker.lorem.words(2),
        rInt(24, 120),
        pick(await getIds(`SELECT id FROM chart_of_accounts`)),
        pick(await getIds(`SELECT id FROM chart_of_accounts`)),
        pick(await getIds(`SELECT id FROM chart_of_accounts`)),
      ],
    );
    assetCategoryIds.push(r.rows[0].id);
  }
  for (let i = 0; i < 15; i++) {
    await Q(
      `INSERT INTO fixed_assets (company_id, category_id, code, NAME, serial_number, purchase_date, purchase_cost, salvage_value, useful_life_months, accumulated_depreciation, supplier_id, branch_id, responsible_id, cost_center_id, status, disposal_date, disposal_value, created_at, updated_at)
       VALUES ($1,$2,'FA' || $3::text,$4,$5,CURRENT_DATE - 365,$6,$7,$8,$9,$10,$11,$12,$13,'active',NULL,NULL,NOW(),NOW())`,
      [
        pick(companies),
        pick(assetCategoryIds),
        i + 1,
        faker.lorem.words(2),
        faker.string.alphanumeric(12),
        rDec(1000, 100000),
        rDec(0, 10000),
        rInt(24, 120),
        rDec(0, 50000),
        pick(partners),
        pick(branches),
        pick(employees),
        pick(await getIds(`SELECT id FROM cost_centers`)),
      ],
    );
  }
  const fixedAssetIds = await getIds(`SELECT id FROM fixed_assets`);
  for (const fa of fixedAssetIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO asset_depreciations (asset_id, period_id, depreciation_date, amount, journal_entry_id, created_at)
         VALUES ($1,$2,CURRENT_DATE,$3,NULL,NOW())`,
        [
          fa,
          pick(await getIds(`SELECT id FROM fiscal_periods`)),
          rDec(100, 5000),
        ],
      );
    }
  }

  // budgets y budget_lines
  const budgetIds = [];
  for (const comp of companies) {
    const r = await Q(
      `INSERT INTO budgets (company_id, fiscal_year_id, NAME, status, created_by, created_at, updated_at)
       VALUES ($1,$2,'Presupuesto 2027','draft',$3,NOW(),NOW()) RETURNING id`,
      [comp, pick(fiscalYearIds), pick(users)],
    );
    budgetIds.push(r.rows[0].id);
  }
  for (const bd of budgetIds) {
    for (let i = 0; i < 5; i++) {
      await Q(
        `INSERT INTO budget_lines (budget_id, account_id, cost_center_id, period_id, planned_amount, created_at)
         VALUES ($1,$2,$3,$4,$5,NOW())`,
        [
          bd,
          pick(await getIds(`SELECT id FROM chart_of_accounts`)),
          pick(await getIds(`SELECT id FROM cost_centers`)),
          pick(await getIds(`SELECT id FROM fiscal_periods`)),
          rDec(1000, 50000),
        ],
      );
    }
  }

  // payroll_periods, payroll_concepts, payslips, payslip_lines
  const payrollPeriodIds = [];
  for (const comp of companies) {
    const r = await Q(
      `INSERT INTO payroll_periods (company_id, NAME, start_date, end_date, payment_date, status, journal_entry_id, created_at, updated_at)
       VALUES ($1,'Periodo quincenal','2027-01-01','2027-01-15','2027-01-20','open',NULL,NOW(),NOW()) RETURNING id`,
      [comp],
    );
    payrollPeriodIds.push(r.rows[0].id);
  }
  for (const comp of companies) {
    for (const [code, name, type, calc] of [
      ["SAL", "Salario base", "earning", "fixed"],
      ["BON", "Bono", "earning", "fixed"],
      ["AFP", "AFP", "deduction", "percent"],
      ["ISSS", "ISSS", "deduction", "percent"],
    ]) {
      await Q(
        `INSERT INTO payroll_concepts (company_id, code, NAME, concept_type, calculation_type, default_value, formula, account_id, is_taxable, is_active, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,true,true,NOW())`,
        [
          comp,
          code,
          name,
          type,
          calc,
          rDec(100, 2000),
          pick(await getIds(`SELECT id FROM chart_of_accounts`)),
        ],
      );
    }
  }
  const payslipIds = [];
  for (const pp of payrollPeriodIds) {
    for (const emp of employees) {
      if (Math.random() < 0.8) {
        const r = await Q(
          `INSERT INTO payslips (payroll_period_id, employee_id, contract_id, worked_days, gross_amount, deductions_amount, net_amount, employer_cost, status, payment_id, created_at, updated_at)
           VALUES ($1,$2,NULL,$3,$4,$5,$6,$7,'draft',NULL,NOW(),NOW()) RETURNING id`,
          [
            pp,
            emp,
            rDec(10, 22),
            rDec(1000, 5000),
            rDec(100, 1000),
            rDec(900, 4000),
            rDec(100, 500),
          ],
        );
        payslipIds.push(r.rows[0].id);
      }
    }
  }
  const payrollConceptIds = await getIds(`SELECT id FROM payroll_concepts`);
  for (const ps of payslipIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO payslip_lines (payslip_id, concept_id, quantity, rate, amount, created_at)
         VALUES ($1,$2,1,$3,$4,NOW())`,
        [ps, pick(payrollConceptIds), rDec(100, 2000), rDec(100, 2000)],
      );
    }
  }

  // attendance_records, leave_types, leave_requests
  for (const emp of employees) {
    for (let i = 0; i < 5; i++) {
      await Q(
        `INSERT INTO attendance_records (employee_id, work_date, check_in, check_out, worked_hours, source, notes, created_at)
         VALUES ($1,CURRENT_DATE - $2::int,NOW(),NOW() + interval '8 hours',$3,'manual',NULL,NOW())`,
        [emp, i, rDec(6, 10)],
      );
    }
  }
  for (const comp of companies) {
    for (const name of [
      "Vacaciones",
      "Enfermedad",
      "Personal",
      "Maternidad/Paternidad",
    ]) {
      await Q(
        `INSERT INTO leave_types (company_id, NAME, is_paid, default_days_year, requires_approval, created_at)
         VALUES ($1,$2,true,$3,true,NOW())`,
        [comp, name, rInt(5, 30)],
      );
    }
  }
  const leaveTypeIds = await getIds(`SELECT id FROM leave_types`);
  for (let i = 0; i < 15; i++) {
    await Q(
      `INSERT INTO leave_requests (employee_id, leave_type_id, start_date, end_date, days, reason, status, approved_by, approved_at, created_at, updated_at)
       VALUES ($1,$2,CURRENT_DATE,CURRENT_DATE + 5,$3,$4,$5,$6,NULL,NOW(),NOW())`,
      [
        pick(employees),
        pick(leaveTypeIds),
        rDec(1, 10),
        faker.lorem.sentence(),
        pick(["pending", "approved", "rejected", "cancelled"]),
        pick(users),
      ],
    );
  }

  // expense_reports y líneas
  let expenseReportIds = [];
  for (let i = 0; i < 10; i++) {
    const r = await Q(
      `INSERT INTO expense_reports (company_id, employee_id, report_number, title, report_date, currency_id, total_amount, status, approved_by, payment_id, created_at, updated_at)
       VALUES ($1,$2,'EX' || $3::text,$4,CURRENT_DATE,$5,$6,$7,$8,NULL,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        pick(employees),
        i + 1,
        faker.lorem.words(3),
        pick(currencies),
        rDec(100, 5000),
        pick(["draft", "submitted", "approved", "rejected", "paid"]),
        pick(users),
      ],
    );
    expenseReportIds.push(r.rows[0].id);
  }
  for (const er of expenseReportIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO expense_report_lines (expense_report_id, expense_date, category, description, account_id, cost_center_id, project_id, amount, tax_id, receipt_url, created_at)
         VALUES ($1,CURRENT_DATE,$2,$3,$4,$5,$6,$7,$8,NULL,NOW())`,
        [
          er,
          faker.lorem.word(),
          faker.lorem.sentence(),
          pick(await getIds(`SELECT id FROM chart_of_accounts`)),
          pick(await getIds(`SELECT id FROM cost_centers`)),
          pick(projectIds),
          rDec(10, 500),
          pick(taxes),
        ],
      );
    }
  }

  // payment_allocations, invoice_taxes
  const paymentIds = await getIds(`SELECT id FROM payments`);
  if (paymentIds.length > 0 && invoiceIds.length > 0) {
    for (let i = 0; i < 20; i++) {
      await Q(
        `INSERT INTO payment_allocations (payment_id, invoice_id, amount, created_at)
         VALUES ($1,$2,$3,NOW())`,
        [pick(paymentIds), pick(invoiceIds), rDec(100, 5000)],
      );
    }
  }
  if (invoiceIds.length > 0) {
    for (const inv of invoiceIds) {
      for (let i = 0; i < 2; i++) {
        await Q(
          `INSERT INTO invoice_taxes (invoice_id, tax_id, base_amount, tax_amount, created_at)
           VALUES ($1,$2,$3,$4,NOW())`,
          [inv, pick(taxes), rDec(1000, 20000), rDec(100, 4000)],
        );
      }
    }
  }

  // user_sessions
  for (const u of users) {
    await Q(
      `INSERT INTO user_sessions (user_id, token_hash, ip_address, user_agent, expires_at, revoked_at, created_at)
       VALUES ($1,$2,$3,$4,NOW() + interval '30 days',NULL,NOW())`,
      [
        u,
        faker.string.alphanumeric(64),
        faker.internet.ipv4(),
        faker.internet.userAgent(),
      ],
    );
  }

  // boms, bom_lines, bom_operations
  let bomsIds = [];
  for (const comp of companies) {
    for (const prod of products) {
      if (Math.random() < 0.5) {
        const r = await Q(
          `INSERT INTO boms (company_id, product_id, variant_id, code, VERSION, bom_type, quantity, uom_id, is_active, created_at, updated_at)
           VALUES ($1,$2,NULL,'BOM' || $3::text,'1','manufacture',1,$4,true,NOW(),NOW()) RETURNING id`,
          [comp, prod, prod, pick(uoms)],
        );
        bomsIds.push(r.rows[0].id);
      }
    }
  }
  const workCenterIds = await getIds(`SELECT id FROM work_centers`);
  for (const bom of bomsIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO bom_lines (bom_id, component_product_id, component_variant_id, quantity, uom_id, scrap_pct, created_at)
         VALUES ($1,$2,NULL,$3,$4,0,NOW())`,
        [bom, pick(products), rDec(1, 10), pick(uoms)],
      );
    }
  }
  for (const bom of bomsIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO bom_operations (bom_id, work_center_id, SEQUENCE, NAME, setup_minutes, duration_minutes, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,NOW())`,
        [
          bom,
          pick(workCenterIds),
          i + 1,
          "Operación " + (i + 1),
          rDec(10, 120),
          rDec(30, 480),
        ],
      );
    }
  }

  // production_orders, production_order_materials, production_order_operations
  const productionOrderIds = [];
  for (let i = 0; i < 8; i++) {
    const r = await Q(
      `INSERT INTO production_orders (company_id, order_number, product_id, variant_id, bom_id, sales_order_id,
        planned_quantity, produced_quantity, uom_id, source_location_id, destination_location_id,
        planned_start, planned_end, status, total_cost, notes, created_by, created_at, updated_at)
       VALUES ($1,'PROD' || $2::text,$3,NULL,$4,$5,$6,0,$7,$8,$9,CURRENT_DATE,
         CURRENT_DATE + 14,'confirmed',$10,NULL,$11,NOW(),NOW()) RETURNING id`,
      [
        pick(companies),
        i + 1,
        pick(products),
        pick(bomsIds),
        pick(salesOrderIds),
        rDec(10, 1000),
        pick(uoms),
        pick(locations),
        pick(locations),
        rDec(1000, 50000),
        pick(users),
      ],
    );
    productionOrderIds.push(r.rows[0].id);
  }
  for (const po of productionOrderIds) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO production_order_materials (production_order_id, product_id, variant_id, lot_id, planned_quantity, consumed_quantity, uom_id, unit_cost, created_at)
         VALUES ($1,$2,NULL,NULL,$3,0,$4,$5,NOW())`,
        [po, pick(products), rDec(1, 100), pick(uoms), rDec(100, 10000)],
      );
    }
  }
  for (const po of productionOrderIds) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO production_order_operations (production_order_id, work_center_id, SEQUENCE, NAME, planned_minutes, actual_minutes, status, started_at, finished_at, created_at)
         VALUES ($1,$2,$3,$4,$5,0,'pending',NULL,NULL,NOW())`,
        [po, pick(workCenterIds), i + 1, "Operación " + (i + 1), rDec(30, 480)],
      );
    }
  }

  // shipments, partner_categories, partner_bank_accounts, crm_campaigns
  const carrierIds = await getIds(`SELECT id FROM carriers`);
  if (deliveryNoteIds.length > 0 && carrierIds.length > 0) {
    for (const dn of deliveryNoteIds) {
      if (Math.random() < 0.7) {
        await Q(
          `INSERT INTO shipments (company_id, delivery_note_id, carrier_id, tracking_number, vehicle_plate, driver_name, shipped_at, delivered_at, shipping_cost, status, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,NOW(),NOW() + interval '3 days',$7,'delivered',NOW(),NOW())`,
          [
            pick(companies),
            dn,
            pick(carrierIds),
            "TRK" + faker.string.alphanumeric(10),
            faker.string.alphanumeric(8).toUpperCase(),
            faker.person.fullName(),
            rDec(50, 500),
          ],
        );
      }
    }
  }
  for (const comp of companies) {
    for (let i = 0; i < 3; i++) {
      await Q(
        `INSERT INTO partner_categories (company_id, parent_id, NAME, created_at)
         VALUES ($1,NULL,$2,NOW())`,
        [comp, faker.lorem.word()],
      );
    }
  }
  for (const p of partners) {
    if (Math.random() < 0.5) {
      await Q(
        `INSERT INTO partner_bank_accounts (partner_id, bank_id, account_holder, account_number, iban, currency_id, is_default, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,true,NOW())`,
        [
          p,
          pick(banks),
          faker.person.fullName(),
          faker.string.numeric(16),
          "ES" + rInt(10, 99) + faker.string.alphanumeric(18),
          pick(currencies),
        ],
      );
    }
  }
  for (const comp of companies) {
    for (let i = 0; i < 2; i++) {
      await Q(
        `INSERT INTO crm_campaigns (company_id, NAME, start_date, end_date, budget, status, created_at, updated_at)
         VALUES ($1,'Campaña' || $2::text,CURRENT_DATE,CURRENT_DATE + 90,$3,'planned',NOW(),NOW())`,
        [comp, i + 1, rDec(1000, 50000)],
      );
    }
  }

  // cash_registers, payments, payment_allocations, pos_sessions
  {
    let cashRegisterIds = await getIds(`SELECT id FROM cash_registers`);
    if (cashRegisterIds.length === 0) {
      for (const comp of companies) {
        for (let i = 0; i < 2; i++) {
          await Q(
            `INSERT INTO cash_registers (company_id, branch_id, NAME, gl_account_id, currency_id, is_active, created_at, updated_at)
             VALUES ($1,$2,'Caja' || $3::text,$4,$5,true,NOW(),NOW())`,
            [
              comp,
              pick(branches),
              i + 1,
              pick(await getIds(`SELECT id FROM chart_of_accounts`)),
              pick(currencies),
            ],
          );
        }
      }
      cashRegisterIds = await getIds(`SELECT id FROM cash_registers`);
    }

    let paymentIds = await getIds(`SELECT id FROM payments`);
    if (paymentIds.length === 0) {
      for (let i = 0; i < 15; i++) {
        await Q(
          `INSERT INTO payments (company_id, payment_number, payment_type, partner_id, payment_method_id,
            bank_account_id, cash_register_id, payment_date, amount, currency_id, exchange_rate,
            reference, status, journal_entry_id, notes, created_by, created_at, updated_at)
           VALUES ($1,'PAY' || $2::text,'inbound',$3,$4,$5,$6,CURRENT_DATE,$7,$8,1,NULL,'posted',NULL,NULL,$9,NOW(),NOW())`,
          [
            pick(companies),
            i + 1,
            pick(partners),
            pick(paymentMethods),
            pick(bankAccounts),
            pick(cashRegisterIds),
            rDec(100, 10000),
            pick(currencies),
            pick(users),
          ],
        );
      }
      paymentIds = await getIds(`SELECT id FROM payments`);
    }

    if (paymentIds.length > 0 && invoiceIds.length > 0) {
      for (let i = 0; i < 20; i++) {
        await Q(
          `INSERT INTO payment_allocations (payment_id, invoice_id, amount, created_at)
           VALUES ($1,$2,$3,NOW())`,
          [pick(paymentIds), pick(invoiceIds), rDec(100, 5000)],
        );
      }
    }

    for (const cr of cashRegisterIds) {
      await Q(
        `INSERT INTO pos_sessions (company_id, cash_register_id, opened_by, closed_by, opened_at, closed_at, opening_balance, closing_balance, expected_balance, status, notes, created_at)
         VALUES ($1,$2,$3,NULL,NOW(),NULL,$4,NULL,$4,'open',NULL,NOW())`,
        [pick(companies), cr, pick(users), rDec(100, 5000)],
      );
    }
  }

  console.log("Todas las tablas han sido llenadas con datos ficticios.");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
